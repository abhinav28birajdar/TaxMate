-- The hosted legacy schema only contains ca_firms. Provision the private
-- organization parent before the auth trigger can assign a CA workspace.
CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  name text NOT NULL,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.organizations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.organizations TO service_role;

-- Do not depend on the schema where uuid-ossp is installed.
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
      extracted_org_id := pg_catalog.gen_random_uuid();
    END IF;
  EXCEPTION WHEN others THEN
    IF extracted_role = 'CA'::user_role THEN
      extracted_org_id := pg_catalog.gen_random_uuid();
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
    COALESCE(NEW.raw_user_meta_data, '{}'::jsonb) - 'role' - 'organization_id'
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
    COALESCE(NEW.raw_user_meta_data, '{}'::jsonb) - 'role' - 'organization_id'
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
      NEW.id, extracted_icai, extracted_firm_name, 'Chartered Accountant', 1500, 2500, FALSE, extracted_slug, 'PENDING'::ca_status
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
