BEGIN;

CREATE TABLE public.gst_reconciliation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  period text NOT NULL CHECK (period ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$'),
  recipient_gstin text NOT NULL CHECK (length(recipient_gstin) = 15),
  input_digest text NOT NULL CHECK (length(input_digest) = 64),
  counts jsonb NOT NULL CHECK (jsonb_typeof(counts) = 'object'),
  results jsonb NOT NULL CHECK (jsonb_typeof(results) = 'array' AND jsonb_array_length(results) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, request_id),
  UNIQUE (owner_id, id)
);

CREATE INDEX gst_reconciliation_owner_created_idx
ON public.gst_reconciliation(owner_id, created_at DESC, id DESC);
CREATE INDEX gst_reconciliation_client_idx ON public.gst_reconciliation(client_id);

CREATE TABLE public.gst_reconciliation_reviews (
  owner_id uuid NOT NULL,
  run_id uuid NOT NULL,
  item_index integer NOT NULL CHECK (item_index BETWEEN 0 AND 1999),
  decision text NOT NULL CHECK (decision IN ('accepted', 'investigate')),
  note text NOT NULL CHECK (length(note) <= 1000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, run_id, item_index),
  FOREIGN KEY (owner_id, run_id) REFERENCES public.gst_reconciliation(owner_id, id) ON DELETE CASCADE
);

ALTER TABLE public.gst_reconciliation ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gst_reconciliation_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gst_reconciliation, public.gst_reconciliation_reviews FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.gst_reconciliation TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.gst_reconciliation_reviews TO service_role;

-- All GST return writes go through the role- and type-checked server API.
-- Restrictive policies leave existing read and non-GST write policies intact.
CREATE POLICY gst_server_insert ON public.tax_filings AS RESTRICTIVE FOR INSERT TO anon, authenticated
WITH CHECK (filing_type NOT IN ('GSTR_1', 'GSTR_3B', 'GSTR_9'));
CREATE POLICY gst_server_update ON public.tax_filings AS RESTRICTIVE FOR UPDATE TO anon, authenticated
USING (filing_type NOT IN ('GSTR_1', 'GSTR_3B', 'GSTR_9'))
WITH CHECK (filing_type NOT IN ('GSTR_1', 'GSTR_3B', 'GSTR_9'));
CREATE POLICY gst_server_delete ON public.tax_filings AS RESTRICTIVE FOR DELETE TO anon, authenticated
USING (filing_type NOT IN ('GSTR_1', 'GSTR_3B', 'GSTR_9'));

COMMIT;
