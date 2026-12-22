-- Run after the accounting migration on a disposable database.
BEGIN;

INSERT INTO public.users (id, email, role)
VALUES ('818d487c-4c80-4b0a-8615-e8551290b446', 'owner-a@example.test', 'CA'),
       ('d554ef11-61e7-4ba8-b787-8dfb25ad3ca9', 'owner-b@example.test', 'CA');

INSERT INTO public.chart_of_accounts (owner_id, name, account_type)
VALUES ('818d487c-4c80-4b0a-8615-e8551290b446', 'Bank', 'asset'),
       ('818d487c-4c80-4b0a-8615-e8551290b446', 'Revenue', 'income'),
       ('d554ef11-61e7-4ba8-b787-8dfb25ad3ca9', 'Other Bank', 'asset');

SET LOCAL ROLE service_role;
DO $$
DECLARE
  owner_a constant uuid := '818d487c-4c80-4b0a-8615-e8551290b446';
  owner_b constant uuid := 'd554ef11-61e7-4ba8-b787-8dfb25ad3ca9';
  request_id constant uuid := 'd0c18b41-c5e8-4196-9af9-b76bdb09e592';
  draft_id uuid;
  next_id uuid;
  result record;
BEGIN
  draft_id := public.save_accounting_voucher(owner_a, request_id, DATE '2026-10-20', 'First voucher', 'Bank', 'Revenue', 0.10, 'draft');
  ASSERT draft_id = public.save_accounting_voucher(owner_a, request_id, DATE '2026-10-20', 'First voucher', 'Bank', 'Revenue', 0.10, 'draft'),
    'Retry should return the original voucher';

  SELECT * INTO result FROM public.accounting_balances(owner_a, DATE '2026-10-31') WHERE name = 'Bank';
  ASSERT result.debit::numeric = 0, 'Drafts must not affect balances';

  UPDATE public.journal_entries SET status = 'posted', posted_at = now() WHERE id = draft_id;
  SELECT * INTO result FROM public.accounting_balances(owner_a, DATE '2026-10-31') WHERE name = 'Bank';
  ASSERT result.debit::numeric = 0.10 AND result.credit::numeric = 0, 'Posting must recognize exact paise';
  SELECT * INTO result FROM public.accounting_balances(owner_a, DATE '2026-11-30', DATE '2026-11-01') WHERE name = 'Bank';
  ASSERT result.opening::numeric = 0.10 AND result.debit::numeric = 0, 'Opening balance should precede the period';
  ASSERT NOT EXISTS (SELECT FROM public.accounting_balances(owner_b, DATE '2026-10-31') WHERE name = 'Bank'),
    'Balances cannot include another owner''s account';

  BEGIN
    UPDATE public.journal_entries SET amount = 999 WHERE id = draft_id;
    RAISE EXCEPTION 'Posted vouchers must be immutable';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  BEGIN
    PERFORM public.save_accounting_voucher(owner_a, gen_random_uuid(), DATE '2026-10-20', 'Cross owner', 'Other Bank', 'Revenue', 1, 'posted');
    RAISE EXCEPTION 'A voucher must use accounts belonging to its owner';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  next_id := public.save_accounting_voucher(owner_a, gen_random_uuid(), DATE '2026-10-20', 'Withdraw draft', 'Bank', 'Revenue', 1, 'draft');
  UPDATE public.journal_entries SET deleted_at = now() WHERE id = next_id;
  next_id := public.save_accounting_voucher(owner_a, gen_random_uuid(), DATE '2026-10-20', 'Third voucher', 'Bank', 'Revenue', 1, 'draft');
  SELECT voucher_number INTO result FROM public.journal_entries WHERE id = next_id;
  ASSERT result.voucher_number = 'JV-2026-003', 'Withdrawn vouchers must retain their number';
END;
$$;

RESET ROLE;
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  ASSERT NOT has_table_privilege(current_user, 'public.journal_entries', 'SELECT');
  ASSERT NOT has_table_privilege(current_user, 'public.chart_of_accounts', 'INSERT');
  ASSERT NOT has_function_privilege(current_user, 'public.accounting_balances(uuid,date,date)', 'EXECUTE');
END;
$$;
ROLLBACK;
