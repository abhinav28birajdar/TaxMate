CREATE OR REPLACE FUNCTION public.sync_conversation_participants()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ca_user UUID;
  client_user UUID;
  derived_ca UUID;
  derived_portal UUID;
BEGIN
  IF cardinality(NEW.participant_ids) < 2 AND NEW.client_id IS NOT NULL THEN
    SELECT c.assigned_ca_id, COALESCE(c.portal_user_id, NEW.client_id)
    INTO derived_ca, derived_portal
    FROM public.clients c
    WHERE c.id = NEW.client_id;

    derived_ca := COALESCE(NEW.ca_id, derived_ca, auth.uid());
    derived_portal := COALESCE(derived_portal, NEW.client_id);

    IF derived_ca IS NOT NULL AND derived_portal IS NOT NULL AND derived_ca <> derived_portal THEN
      NEW.participant_ids := ARRAY[derived_ca, derived_portal];
    END IF;
  END IF;

  IF cardinality(NEW.participant_ids) < 2 AND NEW.ca_id IS NOT NULL AND NEW.client_id IS NOT NULL THEN
    NEW.participant_ids := ARRAY[NEW.ca_id, NEW.client_id];
  END IF;

  IF cardinality(NEW.participant_ids) < 2 THEN
    RAISE EXCEPTION 'A conversation requires at least two participants';
  END IF;

  SELECT id INTO ca_user
  FROM public.users
  WHERE id = ANY(NEW.participant_ids) AND role IN ('CA', 'STAFF')
  ORDER BY array_position(NEW.participant_ids, id)
  LIMIT 1;

  SELECT id INTO client_user
  FROM public.users
  WHERE id = ANY(NEW.participant_ids) AND id IS DISTINCT FROM ca_user
  ORDER BY array_position(NEW.participant_ids, id)
  LIMIT 1;

  NEW.ca_id := COALESCE(ca_user, NEW.ca_id, NEW.participant_ids[1]);
  NEW.client_id := COALESCE(NEW.client_id, client_user, NEW.participant_ids[2]);
  RETURN NEW;
END;
$$;
