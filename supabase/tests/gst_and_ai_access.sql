-- Run after all three TaxMate 3.0 working-tree migrations on a disposable database.
BEGIN;

INSERT INTO public.users (id, email, role)
VALUES ('aeb5ae7f-88df-4262-8f20-a96e94a8999b', 'review-owner@example.test', 'CA'),
       ('8b1184d9-6a85-44df-868c-f6c38a6ccba3', 'other-owner@example.test', 'CA');
INSERT INTO public.clients (id, assigned_ca_id, full_name, email)
VALUES ('2d328319-509f-4eaf-afa2-e1eeb085a263', 'aeb5ae7f-88df-4262-8f20-a96e94a8999b', 'Test client', 'client@example.test');

INSERT INTO public.tax_filings (id, ca_id, client_id, filing_type, financial_year)
VALUES ('8b768064-a565-4608-a985-0fb55080c470', 'aeb5ae7f-88df-4262-8f20-a96e94a8999b', '2d328319-509f-4eaf-afa2-e1eeb085a263', 'GSTR_1', '2026');

-- Simulate a permissive baseline rule. The restrictive GST rules must still apply.
CREATE POLICY test_permissive_tax_filing_access ON public.tax_filings FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tax_filings TO authenticated;

SET LOCAL ROLE service_role;
DO $$
DECLARE
  owner_id uuid := 'aeb5ae7f-88df-4262-8f20-a96e94a8999b';
  other_id uuid := '8b1184d9-6a85-44df-868c-f6c38a6ccba3';
  client_id uuid := '2d328319-509f-4eaf-afa2-e1eeb085a263';
  run_id uuid;
  test_turn uuid := gen_random_uuid();
BEGIN
  INSERT INTO public.ai_chat_turns (owner_id, request_id, prompt, reply, source)
  VALUES (owner_id, test_turn, 'Question', 'Answer', 'gemini');
  BEGIN
    INSERT INTO public.ai_chat_turns (owner_id, request_id, prompt, reply, source)
    VALUES (owner_id, test_turn, 'Question', 'Duplicate', 'gemini');
    RAISE EXCEPTION 'Duplicate assistant request was accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  INSERT INTO public.ai_chat_turns (owner_id, request_id, prompt, reply, source)
  VALUES (other_id, test_turn, 'Other question', 'Other answer', 'workspace');

  INSERT INTO public.gst_reconciliation (owner_id, client_id, request_id, period, recipient_gstin, input_digest, counts, results)
  VALUES (owner_id, client_id, gen_random_uuid(), '2026-12', '27ABCDE1234F1Z5', repeat('a', 64), '{}', '[{}]')
  RETURNING id INTO run_id;
  INSERT INTO public.gst_reconciliation_reviews (owner_id, run_id, item_index, decision, note)
  VALUES (owner_id, run_id, 0, 'investigate', 'Review due');
  BEGIN
    INSERT INTO public.gst_reconciliation_reviews (owner_id, run_id, item_index, decision, note)
    VALUES (other_id, run_id, 1, 'accepted', '');
    RAISE EXCEPTION 'Review attached to a run belonging to another practitioner';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
END;
$$;

RESET ROLE;
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  owner_id uuid := 'aeb5ae7f-88df-4262-8f20-a96e94a8999b';
  client_id uuid := '2d328319-509f-4eaf-afa2-e1eeb085a263';
BEGIN
  ASSERT NOT has_table_privilege(current_user, 'public.ai_chat_turns', 'SELECT');
  ASSERT NOT has_table_privilege(current_user, 'public.gst_reconciliation', 'SELECT');
  ASSERT NOT has_table_privilege(current_user, 'public.gst_reconciliation_reviews', 'INSERT');
  ASSERT EXISTS (SELECT FROM public.tax_filings WHERE id = '8b768064-a565-4608-a985-0fb55080c470');
  UPDATE public.tax_filings SET filing_type = 'OTHER' WHERE id = '8b768064-a565-4608-a985-0fb55080c470';
  ASSERT NOT FOUND, 'GST records cannot be updated through the direct Data API';
  DELETE FROM public.tax_filings WHERE id = '8b768064-a565-4608-a985-0fb55080c470';
  ASSERT NOT FOUND, 'GST records cannot be deleted through the direct Data API';
  BEGIN
    INSERT INTO public.tax_filings (ca_id, client_id, filing_type, financial_year)
    VALUES (owner_id, client_id, 'GSTR_3B', '2026');
    RAISE EXCEPTION 'Direct GST write was accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  INSERT INTO public.tax_filings (ca_id, client_id, filing_type, financial_year)
  VALUES (owner_id, client_id, 'TDS_24Q', '2026');
END;
$$;

ROLLBACK;
