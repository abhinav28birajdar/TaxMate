BEGIN;

CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT auth.role() = 'service_role' OR upper(coalesce(
    nullif(auth.jwt() -> 'app_metadata' ->> 'role', ''),
    auth.jwt() -> 'app_metadata' ->> 'user_role', ''
  )) IN ('SUPER_ADMIN', 'SUPERADMIN', 'ADMIN');
$$;

-- Keep role and tenant assignments under server control. Profile creation is
-- handled by the auth trigger and the service-role provisioning routes.
DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles FOR INSERT
  WITH CHECK (public.is_admin_user());

CREATE OR REPLACE FUNCTION public.guard_sensitive_profile_columns()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF auth.role() = 'authenticated' AND NOT public.is_admin_user() THEN
    NEW.role := OLD.role;
    NEW.is_verified := OLD.is_verified;
    NEW.is_active := OLD.is_active;
    NEW.organization_id := OLD.organization_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_sensitive_user_columns()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF auth.role() = 'authenticated' AND NOT public.is_admin_user() THEN
    NEW.role := OLD.role;
    NEW.status := OLD.status;
    NEW.email_verified := OLD.email_verified;
    NEW.email_verified_at := OLD.email_verified_at;
    NEW.organization_id := OLD.organization_id;
  END IF;
  RETURN NEW;
END;
$$;

-- The directory uses public_ca_profiles. Base records contain private fields.
DROP POLICY IF EXISTS ca_profiles_public_read ON public.ca_profiles;
CREATE POLICY ca_profiles_public_read ON public.ca_profiles FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin_user());

CREATE OR REPLACE FUNCTION public.guard_ca_verification()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF auth.role() = 'authenticated' AND NOT public.is_admin_user() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.status := 'PENDING';
      NEW.approved_by := NULL;
      NEW.approved_at := NULL;
      NEW.rejection_reason := NULL;
    ELSE
      NEW.status := OLD.status;
      NEW.approved_by := OLD.approved_by;
      NEW.approved_at := OLD.approved_at;
      NEW.rejection_reason := OLD.rejection_reason;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_ca_verification ON public.ca_profiles;
CREATE TRIGGER guard_ca_verification BEFORE INSERT OR UPDATE ON public.ca_profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_ca_verification();

-- Relationships grant access to client records and may only be changed by
-- validated server workflows (including engagement acceptance).
DROP POLICY IF EXISTS ca_client_rel_access ON public.ca_client_relationships;
CREATE POLICY ca_client_rel_access ON public.ca_client_relationships FOR SELECT
  USING (ca_id = auth.uid() OR client_id = auth.uid() OR public.is_admin_user());

-- Only the public maintenance notice needs to be visible to middleware.
DROP POLICY IF EXISTS system_settings_read ON public.system_settings;
CREATE POLICY system_settings_read ON public.system_settings FOR SELECT
  USING (key = 'maintenance_mode' OR public.is_admin_user());

-- Subscriptions go through a validated server endpoint.
DROP POLICY IF EXISTS maintenance_subscribers_insert ON public.maintenance_subscribers;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'audit_logs'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.audit_logs;
  END IF;
END;
$$;

-- Trust tenant assignments only when set by the authentication service.
CREATE OR REPLACE FUNCTION public.handle_auth_user_created()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  extracted_role user_role := 'CLIENT'::user_role;
  raw_app_role TEXT := COALESCE(NULLIF(UPPER(NEW.raw_app_meta_data->>'role'), ''), '');
  raw_user_role TEXT := COALESCE(NULLIF(UPPER(NEW.raw_user_meta_data->>'role'), ''), '');
  extracted_name TEXT;
  extracted_org_id UUID;
  extracted_firm_name TEXT;
  extracted_icai TEXT;
  extracted_pan TEXT;
  extracted_slug TEXT;
BEGIN
  extracted_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    split_part(NEW.email, '@', 1)
  );

  IF raw_app_role IN ('SUPER_ADMIN', 'ADMIN') THEN
    extracted_role := 'SUPER_ADMIN'::user_role;
  ELSIF raw_app_role = 'STAFF' THEN
    extracted_role := 'STAFF'::user_role;
  ELSIF raw_app_role IN ('CA', 'FIRM_ADMIN') OR raw_user_role IN ('CA', 'FIRM_ADMIN') THEN
    extracted_role := 'CA'::user_role;
  ELSE
    extracted_role := 'CLIENT'::user_role;
  END IF;

  extracted_firm_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'firmName'), ''),
    extracted_name || ' Practice'
  );
  extracted_icai := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'membershipNumber'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'icaiNumber'), '')
  );
  extracted_pan := NULLIF(UPPER(TRIM(COALESCE(NEW.raw_user_meta_data->>'pan', ''))), '');
  extracted_slug := LOWER(REGEXP_REPLACE(extracted_name, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || SUBSTRING(NEW.id::text, 1, 6);

  BEGIN
    IF NULLIF(NEW.raw_app_meta_data->>'organization_id', '') IS NOT NULL THEN
      extracted_org_id := (NEW.raw_app_meta_data->>'organization_id')::UUID;
    ELSIF extracted_role = 'CA'::user_role THEN
      extracted_org_id := uuid_generate_v4();
    END IF;
  EXCEPTION WHEN others THEN
    IF extracted_role = 'CA'::user_role THEN
      extracted_org_id := uuid_generate_v4();
    ELSE
      extracted_org_id := NULL;
    END IF;
  END;

  IF extracted_org_id IS NOT NULL THEN
    INSERT INTO public.organizations (id, name, email)
    VALUES (extracted_org_id, extracted_firm_name, NEW.email)
    ON CONFLICT (id) DO NOTHING;
  END IF;

  INSERT INTO public.profiles (
    id, email, full_name, role, avatar_url, is_verified, organization_id, metadata
  )
  VALUES (
    NEW.id,
    NEW.email,
    extracted_name,
    extracted_role,
    NEW.raw_user_meta_data->>'avatar_url',
    COALESCE(NEW.email_confirmed_at IS NOT NULL, FALSE),
    extracted_org_id,
    COALESCE(NEW.raw_user_meta_data, '{}'::jsonb)
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name),
    role = EXCLUDED.role,
    is_verified = EXCLUDED.is_verified,
    organization_id = COALESCE(EXCLUDED.organization_id, public.profiles.organization_id),
    metadata = COALESCE(EXCLUDED.metadata, public.profiles.metadata),
    updated_at = NOW();

  INSERT INTO public.users (
    id, email, name, phone, avatar_url, role, status, email_verified, email_verified_at, organization_id, metadata
  )
  VALUES (
    NEW.id,
    NEW.email,
    extracted_name,
    NULLIF(TRIM(NEW.raw_user_meta_data->>'phone'), ''),
    NEW.raw_user_meta_data->>'avatar_url',
    extracted_role,
    CASE
      WHEN NEW.email_confirmed_at IS NOT NULL THEN 'ACTIVE'::user_status
      ELSE 'PENDING_VERIFICATION'::user_status
    END,
    COALESCE(NEW.email_confirmed_at IS NOT NULL, FALSE),
    NEW.email_confirmed_at,
    extracted_org_id,
    COALESCE(NEW.raw_user_meta_data, '{}'::jsonb)
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    name = COALESCE(NULLIF(EXCLUDED.name, ''), public.users.name),
    role = EXCLUDED.role,
    email_verified = EXCLUDED.email_verified,
    email_verified_at = COALESCE(EXCLUDED.email_verified_at, public.users.email_verified_at),
    organization_id = COALESCE(EXCLUDED.organization_id, public.users.organization_id),
    metadata = COALESCE(EXCLUDED.metadata, public.users.metadata),
    updated_at = NOW();

  INSERT INTO public.user_profiles (user_id, display_name)
  VALUES (NEW.id, extracted_name)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  IF extracted_role = 'CA'::user_role THEN
    INSERT INTO public.ca_profiles (
      user_id, icai_membership_number, firm_name, designation, consultation_fee, hourly_rate, public_profile, slug, status
    )
    VALUES (
      NEW.id, extracted_icai, extracted_firm_name, 'Chartered Accountant', 1500, 2500, TRUE, extracted_slug, 'PENDING'::ca_status
    )
    ON CONFLICT (user_id) DO NOTHING;
  ELSIF extracted_role = 'CLIENT'::user_role THEN
    INSERT INTO public.client_profiles (
      user_id, pan_number, business_name
    )
    VALUES (
      NEW.id, extracted_pan, extracted_name
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

COMMIT;
