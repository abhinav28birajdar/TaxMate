import { createClient } from '@/utils/supabase/server';
import { NextResponse } from 'next/server';
import { getDashboardPathForRole, normalizeRole } from '@/lib/auth-routing';
import { ensureUserProvisioned } from '@/lib/backend/provision-user';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next');

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      let provisionedRole: string | null = null;
      try {
        const provisioned = await ensureUserProvisioned(data.user);
        provisionedRole = provisioned.role;
      } catch (syncErr) {
        console.warn('Callback user provisioning warning:', syncErr);
      }

      const safeNext =
        next && next.startsWith('/') && !next.startsWith('//') ? next : null;

      if (safeNext) {
        return NextResponse.redirect(`${origin}${safeNext}`);
      }

      const role = normalizeRole(
        provisionedRole ||
          data.user.app_metadata?.role ||
          data.user.app_metadata?.user_role ||
          null
      );
      const redirectPath = getDashboardPathForRole(role);

      return NextResponse.redirect(`${origin}${redirectPath || '/landing'}`);
    }

    return NextResponse.redirect(
      `${origin}/auth/auth-code-error?error=${encodeURIComponent(
        error?.message || 'Code exchange failed'
      )}&error_code=${error?.code || 'access_denied'}`
    );
  }

  const error = searchParams.get('error');
  const errorDescription = searchParams.get('error_description');
  const errorCode = searchParams.get('error_code');

  if (error || errorDescription || errorCode) {
    return NextResponse.redirect(
      `${origin}/auth/auth-code-error?error=${encodeURIComponent(
        error || ''
      )}&error_description=${encodeURIComponent(
        errorDescription || ''
      )}&error_code=${errorCode || ''}`
    );
  }

  return NextResponse.redirect(`${origin}/auth/auth-code-error`);
}
