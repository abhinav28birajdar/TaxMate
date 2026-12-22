BEGIN;
CREATE TABLE IF NOT EXISTS public.ca_booking_settings (
  ca_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  slot_minutes integer NOT NULL DEFAULT 30 CHECK (slot_minutes IN (15, 30, 45, 60)),
  weekly_hours jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(weekly_hours) = 'object'),
  blocked_dates date[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ca_booking_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS booking_settings_owner_read ON public.ca_booking_settings;
CREATE POLICY booking_settings_owner_read ON public.ca_booking_settings FOR SELECT
  USING (ca_id = auth.uid() OR public.is_admin_user());

CREATE INDEX IF NOT EXISTS appointments_active_ca_start_idx ON public.appointments (ca_id, start_time)
  WHERE status IN ('PENDING', 'CONFIRMED');

-- Serialize writes for one CA and allow old overlaps to be resolved without
-- rewriting existing appointment records during migration.
CREATE OR REPLACE FUNCTION public.prevent_appointment_overlap()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.status IN ('PENDING', 'CONFIRMED') AND NEW.ca_id IS NOT NULL THEN
    IF TG_OP = 'UPDATE' AND NEW.ca_id IS NOT DISTINCT FROM OLD.ca_id
       AND NEW.start_time = OLD.start_time AND NEW.end_time = OLD.end_time
       AND OLD.status IN ('PENDING', 'CONFIRMED') THEN
      RETURN NEW;
    END IF;
    IF NEW.end_time <= NEW.start_time THEN
      RAISE EXCEPTION 'End time must follow start time' USING ERRCODE = '22023';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW.ca_id::text, 824177));
    IF EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.ca_id = NEW.ca_id AND a.id <> NEW.id AND a.status IN ('PENDING', 'CONFIRMED')
        AND a.start_time < NEW.end_time AND a.end_time > NEW.start_time
    ) THEN
      RAISE EXCEPTION 'This consultation slot is no longer available' USING ERRCODE = '23P01';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_appointment_overlap ON public.appointments;
CREATE TRIGGER prevent_appointment_overlap
BEFORE INSERT OR UPDATE OF ca_id, start_time, end_time, status ON public.appointments
FOR EACH ROW EXECUTE FUNCTION public.prevent_appointment_overlap();

CREATE OR REPLACE FUNCTION public.book_ca_slot(
  practitioner_id uuid, client_user uuid, slot_start timestamptz, expected_fee numeric, booking_notes text DEFAULT NULL
)
RETURNS public.appointments
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  schedule public.ca_booking_settings%ROWTYPE;
  appointment public.appointments%ROWTYPE;
  consultation_fee numeric;
  local_start timestamp := slot_start AT TIME ZONE 'Asia/Kolkata';
  day_hours jsonb;
  opens_at timestamp;
  closes_at timestamp;
  slot_size interval;
BEGIN
  SELECT cp.consultation_fee INTO consultation_fee FROM public.ca_profiles cp
  JOIN public.users u ON u.id = cp.user_id
  WHERE cp.user_id = practitioner_id AND cp.public_profile AND cp.status = 'APPROVED'
    AND u.role = 'CA' AND u.status = 'ACTIVE' AND u.deleted_at IS NULL;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF coalesce(consultation_fee, 0) IS DISTINCT FROM expected_fee THEN
    RAISE EXCEPTION 'The consultation fee changed. Refresh availability before booking.' USING ERRCODE = 'P0001';
  END IF;

  IF client_user = practitioner_id OR NOT EXISTS (
    SELECT 1 FROM public.users u WHERE u.id = client_user AND u.role = 'CLIENT' AND u.status = 'ACTIVE' AND u.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'A client account is required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO schedule FROM public.ca_booking_settings WHERE ca_id = practitioner_id AND enabled FOR SHARE;
  IF NOT FOUND OR slot_start <= now() OR slot_start > now() + interval '31 days'
    OR local_start::date = ANY(schedule.blocked_dates) THEN
    RAISE EXCEPTION 'This consultation slot is unavailable' USING ERRCODE = '23P01';
  END IF;

  day_hours := schedule.weekly_hours -> (extract(isodow FROM local_start)::integer::text);
  opens_at := local_start::date + (day_hours ->> 'start')::time;
  closes_at := local_start::date + (day_hours ->> 'end')::time;
  slot_size := make_interval(mins => schedule.slot_minutes);
  IF opens_at IS NULL OR closes_at IS NULL OR local_start < opens_at OR local_start + slot_size > closes_at
    OR mod(extract(epoch FROM local_start - opens_at), extract(epoch FROM slot_size)) <> 0 THEN
    RAISE EXCEPTION 'This consultation slot is unavailable' USING ERRCODE = '23P01';
  END IF;

  INSERT INTO public.appointments (
    ca_id, client_id, created_by, title, type, appointment_type,
    start_time, end_time, duration_minutes, status, notes, metadata
  ) VALUES (
    practitioner_id, client_user, client_user, 'Tax consultation', 'VIDEO_CALL', 'Tax Consultation',
    slot_start, slot_start + slot_size, schedule.slot_minutes,
    CASE WHEN coalesce(consultation_fee, 0) > 0 THEN 'PENDING'::public.appointment_status ELSE 'CONFIRMED'::public.appointment_status END,
    left(booking_notes, 1000), jsonb_build_object('public_booking', true, 'fee', coalesce(consultation_fee, 0))
  ) RETURNING * INTO appointment;

  INSERT INTO public.notifications (user_id, type, title, message, related_entity_type, related_entity_id)
  VALUES
    (practitioner_id, 'APPOINTMENT_BOOKED', 'New consultation booking', 'A client selected a consultation slot in your TaxMate schedule.', 'appointment', appointment.id),
    (client_user, 'APPOINTMENT_BOOKED', 'Consultation booking saved', 'Open your TaxMate appointments to see the booking and its status.', 'appointment', appointment.id);

  RETURN appointment;
END;
$$;
REVOKE ALL ON FUNCTION public.book_ca_slot(uuid, uuid, timestamptz, numeric, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.book_ca_slot(uuid, uuid, timestamptz, numeric, text) TO service_role;

DROP POLICY IF EXISTS appointments_access ON public.appointments;
CREATE POLICY appointments_access ON public.appointments FOR SELECT
  USING (ca_id = auth.uid() OR created_by = auth.uid() OR public.is_client_owner_or_ca(client_id) OR public.is_admin_user());
DROP POLICY IF EXISTS appointments_legacy_write ON public.appointments;
CREATE POLICY appointments_legacy_write ON public.appointments FOR ALL
  USING (COALESCE(metadata->>'public_booking', 'false') <> 'true' AND (ca_id = auth.uid() OR created_by = auth.uid() OR public.is_client_owner_or_ca(client_id) OR public.is_admin_user()))
  WITH CHECK (COALESCE(metadata->>'public_booking', 'false') <> 'true' AND (ca_id = auth.uid() OR created_by = auth.uid() OR public.is_client_owner_or_ca(client_id) OR public.is_admin_user()));

CREATE OR REPLACE FUNCTION public.notify_public_booking_status()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF COALESCE(NEW.metadata->>'public_booking', 'false') = 'true'
    AND NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('CONFIRMED', 'CANCELLED') THEN
    INSERT INTO public.notifications (user_id, type, title, message, related_entity_type, related_entity_id)
    SELECT u.id, 'APPOINTMENT_BOOKED'::public.notification_type,
      CASE WHEN NEW.status = 'CONFIRMED' THEN 'Consultation confirmed' ELSE 'Consultation cancelled' END,
      'Check your TaxMate appointments for the latest booking details.', 'appointment', NEW.id
    FROM public.users u WHERE u.id IN (NEW.ca_id, NEW.client_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_public_booking_status ON public.appointments;
CREATE TRIGGER notify_public_booking_status AFTER UPDATE OF status ON public.appointments
FOR EACH ROW EXECUTE FUNCTION public.notify_public_booking_status();
COMMIT;
