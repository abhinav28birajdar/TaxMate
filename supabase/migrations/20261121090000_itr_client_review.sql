BEGIN;
ALTER TYPE public.filing_status ADD VALUE IF NOT EXISTS 'CLIENT_APPROVAL_PENDING';
ALTER TYPE public.filing_status ADD VALUE IF NOT EXISTS 'CLIENT_APPROVED';
ALTER TYPE public.filing_status ADD VALUE IF NOT EXISTS 'CHANGES_REQUESTED';
COMMIT;

BEGIN;
ALTER TABLE public.tax_filings
  ADD COLUMN IF NOT EXISTS review_note text,
  ADD COLUMN IF NOT EXISTS client_approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS client_approved_by uuid REFERENCES public.users(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.transition_itr_review(
  filing_id uuid, actor_id uuid, expected_updated_at timestamptz,
  review_action text, reviewer_note text DEFAULT NULL
)
RETURNS public.tax_filings
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  filing public.tax_filings%ROWTYPE;
  client_user uuid;
  recipient uuid;
  next_status public.filing_status;
  event_title text;
  event_message text;
BEGIN
  SELECT * INTO filing FROM public.tax_filings
    WHERE id = filing_id AND filing_type IN ('ITR_1', 'ITR_2', 'ITR_3', 'ITR_4', 'OTHER')
    FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT u.id INTO client_user FROM public.users u WHERE u.id = filing.client_id AND u.role = 'CLIENT';
  IF client_user IS NULL THEN
    SELECT c.portal_user_id INTO client_user FROM public.clients c JOIN public.users u ON u.id = c.portal_user_id
      WHERE c.id = filing.client_id AND u.role = 'CLIENT' AND u.deleted_at IS NULL;
  END IF;
  IF client_user IS NULL THEN
    SELECT p.user_id INTO client_user FROM public.client_profiles p JOIN public.users u ON u.id = p.user_id
      WHERE p.id = filing.client_id AND u.role = 'CLIENT' AND u.deleted_at IS NULL;
  END IF;

  IF review_action = 'request' OR review_action = 'reopen' THEN
    IF filing.ca_id IS DISTINCT FROM actor_id OR client_user = actor_id
       OR NOT EXISTS (SELECT 1 FROM public.users WHERE id = actor_id AND role IN ('CA', 'STAFF', 'SUPER_ADMIN')) THEN
      RAISE EXCEPTION 'Only the assigned practitioner can request or reopen review' USING ERRCODE = '42501';
    END IF;
  ELSIF review_action IN ('approve', 'changes') THEN
    IF client_user IS DISTINCT FROM actor_id THEN RETURN NULL; END IF;
  ELSE
    RAISE EXCEPTION 'Unknown review action' USING ERRCODE = '22023';
  END IF;

  IF filing.updated_at IS DISTINCT FROM expected_updated_at THEN
    RAISE EXCEPTION 'The return has changed. Reload it before taking action.' USING ERRCODE = 'P0001';
  END IF;

  CASE review_action
    WHEN 'request' THEN
      IF client_user IS NULL THEN
        RAISE EXCEPTION 'Link this client to their TaxMate account before requesting approval.' USING ERRCODE = 'P0001';
      END IF;
      IF filing.status IS NULL OR filing.status NOT IN ('IN_PROGRESS', 'UNDER_REVIEW', 'CHANGES_REQUESTED') THEN
        RAISE EXCEPTION 'Move the return into preparation before requesting approval.' USING ERRCODE = 'P0001';
      END IF;
      next_status := 'CLIENT_APPROVAL_PENDING';
      recipient := client_user;
      event_title := 'Tax return ready for review';
      event_message := 'Your CA requested approval of your income tax return in TaxMate.';
    WHEN 'reopen' THEN
      IF filing.status IS NULL OR filing.status NOT IN ('CLIENT_APPROVAL_PENDING', 'CLIENT_APPROVED') THEN
        RAISE EXCEPTION 'This return is already open for editing.' USING ERRCODE = 'P0001';
      END IF;
      next_status := 'UNDER_REVIEW';
      recipient := client_user;
      event_title := 'Tax return review reopened';
      event_message := 'Your CA reopened the return for revision. The revised copy will require a new approval.';
    WHEN 'approve' THEN
      IF filing.status IS DISTINCT FROM 'CLIENT_APPROVAL_PENDING' THEN
        RAISE EXCEPTION 'This return is no longer awaiting approval.' USING ERRCODE = 'P0001';
      END IF;
      next_status := 'CLIENT_APPROVED';
      recipient := filing.ca_id;
      event_title := 'Client approved the return';
      event_message := 'Your client approved the income tax return in TaxMate.';
    WHEN 'changes' THEN
      IF filing.status IS DISTINCT FROM 'CLIENT_APPROVAL_PENDING' OR nullif(btrim(reviewer_note), '') IS NULL THEN
        RAISE EXCEPTION 'A pending review and a note are required to request changes.' USING ERRCODE = 'P0001';
      END IF;
      next_status := 'CHANGES_REQUESTED';
      recipient := filing.ca_id;
      event_title := 'Client requested return changes';
      event_message := 'Open the tax return in TaxMate to read the client’s requested changes.';
  END CASE;

  UPDATE public.tax_filings SET
    status = next_status,
    review_note = CASE WHEN review_action = 'changes' THEN left(btrim(reviewer_note), 2000) ELSE NULL END,
    client_approved_at = CASE WHEN review_action = 'approve' THEN now() ELSE NULL END,
    client_approved_by = CASE WHEN review_action = 'approve' THEN actor_id ELSE NULL END,
    updated_at = now()
  WHERE id = filing_id RETURNING * INTO filing;

  IF recipient IS NOT NULL AND recipient <> actor_id THEN
    INSERT INTO public.notifications (user_id, type, title, message, related_entity_type, related_entity_id, metadata)
    VALUES (recipient, 'SYSTEM', event_title, event_message, 'tax_filing', filing.id,
      jsonb_build_object('actionUrl', CASE WHEN recipient = client_user THEN '/client/returns/' || filing.id ELSE '/ca/income-tax/itr' END));
  END IF;

  RETURN filing;
END;
$$;

REVOKE ALL ON FUNCTION public.transition_itr_review(uuid, uuid, timestamptz, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transition_itr_review(uuid, uuid, timestamptz, text, text) TO service_role;

DROP POLICY IF EXISTS tax_filings_access ON public.tax_filings;
CREATE POLICY tax_filings_access ON public.tax_filings FOR SELECT
  USING (ca_id = auth.uid() OR public.is_client_owner_or_ca(client_id)
    OR EXISTS (SELECT 1 FROM public.client_profiles p WHERE p.id = client_id AND p.user_id = auth.uid())
    OR public.is_admin_user());
DROP POLICY IF EXISTS tax_filings_other_write ON public.tax_filings;
CREATE POLICY tax_filings_other_write ON public.tax_filings FOR ALL
  USING (filing_type NOT IN ('ITR_1', 'ITR_2', 'ITR_3', 'ITR_4', 'OTHER')
    AND (ca_id = auth.uid() OR public.is_client_owner_or_ca(client_id) OR public.is_admin_user()))
  WITH CHECK (filing_type NOT IN ('ITR_1', 'ITR_2', 'ITR_3', 'ITR_4', 'OTHER')
    AND (ca_id = auth.uid() OR public.is_client_owner_or_ca(client_id) OR public.is_admin_user()));
COMMIT;
