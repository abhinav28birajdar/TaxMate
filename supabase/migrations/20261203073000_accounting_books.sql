BEGIN;

-- Migrate practitioner journals out of the settings JSON document. Settings stay
-- intact for rollback, but accounting reads and writes now use these relations.
CREATE TABLE public.chart_of_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  code text CHECK (length(code) BETWEEN 1 AND 24),
  name text NOT NULL CHECK (length(name) > 0),
  account_type text NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'income', 'expense', 'uncategorized')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, id),
  UNIQUE (owner_id, name),
  UNIQUE (owner_id, code)
);

CREATE TABLE public.journal_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  legacy_id text,
  request_id uuid,
  voucher_number text NOT NULL,
  entry_date date NOT NULL,
  description text NOT NULL,
  debit_account_id uuid NOT NULL,
  credit_account_id uuid NOT NULL,
  amount numeric NOT NULL CHECK (amount > 0 AND amount < 'Infinity'::numeric),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'posted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  posted_at timestamptz,
  deleted_at timestamptz CHECK (deleted_at IS NULL OR status = 'draft'),
  UNIQUE (owner_id, legacy_id),
  UNIQUE (owner_id, request_id),
  CONSTRAINT journal_debit_account_fk FOREIGN KEY (owner_id, debit_account_id) REFERENCES public.chart_of_accounts(owner_id, id) DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT journal_credit_account_fk FOREIGN KEY (owner_id, credit_account_id) REFERENCES public.chart_of_accounts(owner_id, id) DEFERRABLE INITIALLY DEFERRED
);

CREATE UNIQUE INDEX journal_new_voucher_number_idx ON public.journal_entries(owner_id, voucher_number)
WHERE legacy_id IS NULL;
CREATE INDEX journal_owner_date_idx ON public.journal_entries(owner_id, entry_date DESC, id DESC);
CREATE INDEX journal_owner_debit_idx ON public.journal_entries(owner_id, debit_account_id);
CREATE INDEX journal_owner_credit_idx ON public.journal_entries(owner_id, credit_account_id);

ALTER TABLE public.chart_of_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chart_of_accounts, public.journal_entries FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.chart_of_accounts TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.journal_entries TO service_role;

-- Expand each balanced voucher into its debit and credit postings.
CREATE VIEW public.journal_lines WITH (security_invoker = true) AS
SELECT j.owner_id, j.id AS entry_id, j.entry_date, j.status, line.account_id, line.debit, line.credit
FROM public.journal_entries j
CROSS JOIN LATERAL (VALUES
  (j.debit_account_id, j.amount, 0::numeric),
  (j.credit_account_id, 0::numeric, j.amount)
) AS line(account_id, debit, credit);
REVOKE ALL ON public.journal_lines FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.journal_lines TO service_role;

CREATE TEMP TABLE taxmate_legacy_journals AS
SELECT s.user_id AS owner_id, item,
       coalesce(nullif(item->>'debitAccount', ''), 'Unspecified debit account') AS debit_name,
       coalesce(nullif(item->>'creditAccount', ''), 'Unspecified credit account') AS credit_name
FROM public.settings s
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(s.metadata->'journal_entries') = 'array'
       THEN s.metadata->'journal_entries' ELSE '[]'::jsonb END
) AS item;

INSERT INTO public.chart_of_accounts (owner_id, name, account_type)
SELECT DISTINCT j.owner_id, names.name,
       CASE names.name WHEN 'Accounts Receivable' THEN 'asset'
                       WHEN 'Consultancy Revenue' THEN 'income' ELSE 'uncategorized' END
FROM taxmate_legacy_journals j
CROSS JOIN LATERAL (VALUES (j.debit_name), (j.credit_name)) AS names(name);

INSERT INTO public.journal_entries (
  owner_id, legacy_id, voucher_number, entry_date, description, debit_account_id,
  credit_account_id, amount, status, created_at
)
SELECT j.owner_id, j.item->>'id', j.item->>'voucherNumber',
       (j.item->>'date')::date, j.item->>'description', d.id, c.id,
       (j.item->>'amount')::numeric, j.item->>'status', (j.item->>'createdAt')::timestamptz
FROM taxmate_legacy_journals j
JOIN public.chart_of_accounts d ON d.owner_id = j.owner_id AND d.name = j.debit_name
JOIN public.chart_of_accounts c ON c.owner_id = j.owner_id AND c.name = j.credit_name;

DROP TABLE taxmate_legacy_journals;

CREATE FUNCTION public.guard_journal_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.status = 'posted' OR OLD.deleted_at IS NOT NULL
     OR (to_jsonb(NEW) - ARRAY['status', 'posted_at', 'deleted_at'])
        IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['status', 'posted_at', 'deleted_at'])
     OR NOT (
       (NEW.status = 'posted' AND NEW.posted_at IS NOT NULL AND NEW.deleted_at IS NULL)
       OR (NEW.status = 'draft' AND NEW.posted_at IS NULL AND NEW.deleted_at IS NOT NULL)
     ) THEN
    RAISE EXCEPTION 'Only draft vouchers may be posted or withdrawn' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_journal_update() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_journal_update BEFORE UPDATE ON public.journal_entries
FOR EACH ROW EXECUTE FUNCTION public.guard_journal_update();

CREATE FUNCTION public.save_accounting_voucher(
  p_owner uuid, p_request_id uuid, p_date date, p_description text, p_debit text,
  p_credit text, p_amount numeric, p_status text
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  saved public.journal_entries%ROWTYPE;
  debit_id uuid;
  credit_id uuid;
  prefix text := 'JV-' || to_char(p_date, 'YYYY') || '-';
  next_number text;
BEGIN
  IF p_request_id IS NULL OR p_amount IS NULL OR p_amount <= 0 OR p_amount > 999999999999.99
     OR scale(p_amount) > 2 OR p_debit = p_credit THEN
    RAISE EXCEPTION 'Invalid journal voucher' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('accounting:' || p_owner::text, 0));
  SELECT * INTO saved FROM public.journal_entries
  WHERE owner_id = p_owner AND request_id = p_request_id;

  SELECT id INTO debit_id FROM public.chart_of_accounts WHERE owner_id = p_owner AND name = p_debit;
  SELECT id INTO credit_id FROM public.chart_of_accounts WHERE owner_id = p_owner AND name = p_credit;
  IF debit_id IS NULL OR credit_id IS NULL THEN
    RAISE EXCEPTION 'Select two accounts from your chart of accounts' USING ERRCODE = '22023';
  END IF;

  IF saved.id IS NOT NULL THEN
    IF saved.deleted_at IS NOT NULL OR ROW(saved.entry_date, saved.description, saved.debit_account_id, saved.credit_account_id, saved.amount)
       IS DISTINCT FROM ROW(p_date, p_description, debit_id, credit_id, p_amount) THEN
      RAISE EXCEPTION 'This voucher request was already used' USING ERRCODE = '23505';
    END IF;
    RETURN saved.id;
  END IF;

  SELECT (coalesce(max(substring(voucher_number FROM '[0-9]+$')::numeric), 0) + 1)::text
  INTO next_number FROM public.journal_entries
  WHERE owner_id = p_owner AND voucher_number ~ ('^' || prefix || '[0-9]+$');

  INSERT INTO public.journal_entries (
    owner_id, request_id, voucher_number, entry_date, description, debit_account_id,
    credit_account_id, amount, status, posted_at
  )
  VALUES (p_owner, p_request_id, prefix || lpad(next_number, greatest(3, length(next_number)), '0'),
          p_date, p_description, debit_id, credit_id, p_amount, p_status,
          CASE WHEN p_status = 'posted' THEN now() END)
  RETURNING id INTO saved.id;
  RETURN saved.id;
END;
$$;

CREATE FUNCTION public.accounting_balances(p_owner uuid, p_through date, p_from date DEFAULT NULL)
RETURNS TABLE (id uuid, code text, name text, account_type text, debit text, credit text, opening text)
LANGUAGE sql STABLE
SET search_path = ''
AS $$
  WITH totals AS (
    SELECT account_id,
      sum(debit) FILTER (WHERE p_from IS NULL OR entry_date >= p_from) AS debit,
      sum(credit) FILTER (WHERE p_from IS NULL OR entry_date >= p_from) AS credit,
      sum(debit - credit) FILTER (WHERE entry_date < p_from) AS opening
    FROM public.journal_lines
    WHERE owner_id = p_owner AND status = 'posted' AND entry_date <= p_through
    GROUP BY account_id
  )
  SELECT a.id, a.code, a.name, a.account_type, coalesce(t.debit, 0)::text,
         coalesce(t.credit, 0)::text, coalesce(t.opening, 0)::text
  FROM public.chart_of_accounts a
  LEFT JOIN totals t ON t.account_id = a.id
  WHERE a.owner_id = p_owner
  ORDER BY a.code NULLS LAST, a.name, a.id;
$$;

REVOKE ALL ON FUNCTION public.save_accounting_voucher(uuid, uuid, date, text, text, text, numeric, text),
  public.accounting_balances(uuid, date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_accounting_voucher(uuid, uuid, date, text, text, text, numeric, text),
  public.accounting_balances(uuid, date, date) TO service_role;

COMMIT;
