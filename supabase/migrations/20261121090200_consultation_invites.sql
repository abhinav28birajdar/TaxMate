BEGIN;
CREATE TABLE IF NOT EXISTS public.consultation_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  caller_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'RINGING' CHECK (status IN ('RINGING', 'ACCEPTED', 'DECLINED')),
  expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (appointment_id, caller_id, recipient_id),
  CHECK (caller_id <> recipient_id)
);

CREATE INDEX IF NOT EXISTS consultation_invites_recipient_idx ON public.consultation_invites (recipient_id, expires_at);
ALTER TABLE public.consultation_invites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS consultation_invites_participants ON public.consultation_invites;
CREATE POLICY consultation_invites_participants ON public.consultation_invites FOR SELECT
  USING (auth.uid() = recipient_id OR auth.uid() = caller_id);

CREATE OR REPLACE FUNCTION public.ring_consultation(appointment_key uuid, actor_id uuid)
RETURNS public.consultation_invites
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  appointment public.appointments%ROWTYPE;
  invite public.consultation_invites%ROWTYPE;
  client_user uuid;
  other_participant uuid;
BEGIN
  SELECT * INTO appointment FROM public.appointments a WHERE a.id = appointment_key FOR SHARE;
  IF NOT FOUND OR appointment.type IS DISTINCT FROM 'VIDEO_CALL' OR appointment.status IS DISTINCT FROM 'CONFIRMED'
    OR now() < appointment.start_time - interval '15 minutes' OR now() > appointment.end_time + interval '30 minutes' THEN
    RETURN NULL;
  END IF;

  SELECT u.id INTO client_user FROM public.users u
    WHERE u.id = appointment.client_id AND u.role = 'CLIENT' AND u.status = 'ACTIVE' AND u.deleted_at IS NULL;
  IF client_user IS NULL THEN
    SELECT c.portal_user_id INTO client_user FROM public.clients c JOIN public.users u ON u.id = c.portal_user_id
      WHERE c.id = appointment.client_id AND u.role = 'CLIENT' AND u.status = 'ACTIVE' AND u.deleted_at IS NULL;
  END IF;
  IF client_user IS NULL THEN
    SELECT p.user_id INTO client_user FROM public.client_profiles p JOIN public.users u ON u.id = p.user_id
      WHERE p.id = appointment.client_id AND u.role = 'CLIENT' AND u.status = 'ACTIVE' AND u.deleted_at IS NULL;
  END IF;

  IF actor_id = appointment.ca_id THEN
    other_participant := client_user;
  ELSIF actor_id = client_user THEN
    other_participant := appointment.ca_id;
  ELSE
    RETURN NULL;
  END IF;

  IF other_participant IS NULL OR other_participant = actor_id OR NOT EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = other_participant AND u.status = 'ACTIVE' AND u.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'The other participant does not have an active account' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.consultation_invites (appointment_id, caller_id, recipient_id, expires_at)
  VALUES (appointment_key, actor_id, other_participant, now() + interval '90 seconds')
  ON CONFLICT (appointment_id, caller_id, recipient_id) DO UPDATE
    SET status = 'RINGING', expires_at = EXCLUDED.expires_at, updated_at = now()
    WHERE public.consultation_invites.expires_at <= now()
  RETURNING * INTO invite;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'An invitation was recently sent. Wait a minute before ringing again.' USING ERRCODE = 'P0001';
  END IF;
  RETURN invite;
END;
$$;

REVOKE ALL ON FUNCTION public.ring_consultation(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ring_consultation(uuid, uuid) TO service_role;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'consultation_invites'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.consultation_invites;
  END IF;
END $$;
COMMIT;
