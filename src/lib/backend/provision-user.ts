import type { User } from '@supabase/supabase-js';
import { getServiceClient } from '@/lib/backend/supabase';

function normalizeProvisionRole(raw?: string | null): 'SUPER_ADMIN' | 'CA' | 'STAFF' | 'CLIENT' {
  const upper = String(raw || '').toUpperCase().trim();
  if (upper === 'SUPER_ADMIN' || upper === 'ADMIN') return 'SUPER_ADMIN';
  if (upper === 'CA' || upper === 'FIRM_ADMIN') return 'CA';
  if (upper === 'STAFF') return 'STAFF';
  return 'CLIENT';
}

function slugifyName(input: string, idSuffix: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'ca'}-${idSuffix.slice(0, 6)}`;
}

export async function ensureUserProvisioned(authUser: User) {
  const supabaseAdmin = getServiceClient();
  const userId = authUser.id;
  const email = (authUser.email || '').toLowerCase().trim();
  const meta = (authUser.user_metadata || {}) as Record<string, any>;
  const appMeta = (authUser.app_metadata || {}) as Record<string, any>;

  const { data: existingUser, error: existingUserError } = await supabaseAdmin
    .from('users')
    .select('id, role, status, organization_id, email_verified')
    .eq('id', userId)
    .maybeSingle();
  if (existingUserError) throw existingUserError;

  const requestedRole = normalizeProvisionRole(meta.role || meta.user_role);
  const resolvedRole = normalizeProvisionRole(
    appMeta.role || appMeta.user_role || existingUser?.role || (requestedRole === 'CA' ? 'CA' : 'CLIENT')
  );

  const displayName =
    String(meta.name || meta.full_name || '').trim() ||
    email.split('@')[0] ||
    'TaxMate User';

  const phone = typeof meta.phone === 'string' && meta.phone.trim() ? meta.phone.trim() : null;
  const firmName =
    typeof meta.firmName === 'string' && meta.firmName.trim()
      ? meta.firmName.trim()
      : `${displayName} Practice`;
  const icaiNumber =
    typeof meta.membershipNumber === 'string' && meta.membershipNumber.trim()
      ? meta.membershipNumber.trim()
      : typeof meta.icaiNumber === 'string' && meta.icaiNumber.trim()
        ? meta.icaiNumber.trim()
        : null;
  const panNumber =
    typeof meta.pan === 'string' && meta.pan.trim()
      ? meta.pan.trim().toUpperCase()
      : null;

  const isEmailConfirmed = Boolean(authUser.email_confirmed_at);

  // Sync app_metadata.role if missing or stale (non-destructive)
  if (String(appMeta.role || '').toUpperCase() !== resolvedRole) {
    try {
      await supabaseAdmin.auth.admin.updateUserById(userId, {
        app_metadata: {
          ...appMeta,
          role: resolvedRole,
        },
      });
    } catch (metaErr) {
      console.warn('Could not sync auth app_metadata.role:', metaErr);
    }
  }

  let orgId: string | null = existingUser?.organization_id || null;
  if (!orgId && resolvedRole === 'CA') {
    try {
      const { data: createdOrg } = await supabaseAdmin
        .from('organizations')
        .insert({
          name: firmName,
          email: email || undefined,
        })
        .select('id')
        .single();
      if (createdOrg?.id) {
        orgId = createdOrg.id;
      }
    } catch {
      // Optional if organizations migration isn't applied yet
    }
  }

  const { error: userSyncError } = await supabaseAdmin.from('users').upsert(
    {
      id: userId,
      email,
      name: displayName,
      phone,
      role: resolvedRole,
      ...(!existingUser && { status: isEmailConfirmed ? 'ACTIVE' : 'PENDING_VERIFICATION' }),
      email_verified: isEmailConfirmed || Boolean(existingUser?.email_verified),
      email_verified_at: authUser.email_confirmed_at || null,
      organization_id: orgId,
      last_login_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (userSyncError) throw userSyncError;

  const { data: syncedProfile, error: profileSyncError } = await supabaseAdmin
    .from('profiles')
    .upsert(
      {
        id: userId,
        email,
        full_name: displayName,
        role: resolvedRole,
        is_verified: isEmailConfirmed,
        organization_id: orgId,
        last_login_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single();
  if (profileSyncError) throw profileSyncError;

  await supabaseAdmin
    .from('user_profiles')
    .upsert(
      {
        user_id: userId,
        display_name: displayName,
      },
      { onConflict: 'user_id' }
    );

  await supabaseAdmin
    .from('settings')
    .upsert(
      {
        user_id: userId,
      },
      { onConflict: 'user_id' }
    );

  if (resolvedRole === 'CA') {
    const { data: existingCa } = await supabaseAdmin
      .from('ca_profiles')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();

    if (!existingCa) {
      await supabaseAdmin.from('ca_profiles').insert({
        user_id: userId,
        icai_membership_number: icaiNumber,
        firm_name: firmName,
        designation: 'Chartered Accountant',
        consultation_fee: 1500,
        hourly_rate: 2500,
        public_profile: true,
        slug: slugifyName(displayName, userId),
        status: 'PENDING',
      });
    }
  } else if (resolvedRole === 'CLIENT') {
    const { data: existingClientProf } = await supabaseAdmin
      .from('client_profiles')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();

    if (!existingClientProf) {
      await supabaseAdmin.from('client_profiles').insert({
        user_id: userId,
        pan_number: panNumber,
        business_name: displayName,
      });
    }
  }

  return {
    role: resolvedRole,
    profile: syncedProfile,
  };
}

