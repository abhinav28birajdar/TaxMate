import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getDashboardPathForRole, normalizeRole, isPublicPath, isCaProtectedPath } from '@/lib/auth-routing';
import { parseMaintenanceSetting } from '@/lib/maintenance';

let maintenanceCache: { enabled: boolean; expires: number } | undefined;

async function maintenanceEnabled(url: string, key: string) {
  if (process.env.NEXT_PUBLIC_MAINTENANCE_MODE === 'true') return true;
  if (maintenanceCache && maintenanceCache.expires > Date.now()) return maintenanceCache.enabled;

  let enabled = maintenanceCache?.enabled ?? false;
  try {
    const response = await fetch(`${url}/rest/v1/system_settings?select=value&key=eq.maintenance_mode`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(1500),
    });
    if (response.ok) {
      const rows = await response.json();
      enabled = parseMaintenanceSetting(rows[0]?.value).enabled;
    }
  } catch {
    // Keep the most recent known state when the database is temporarily unavailable.
  }
  maintenanceCache = { enabled, expires: Date.now() + 10_000 };
  return enabled;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const path = request.nextUrl.pathname;
  const inSection = (root: string) => path === root || path.startsWith(`${root}/`);
  const isCaPracticeOs = isCaProtectedPath(path);
  const isClientPortal = inSection('/client') || (inSection('/portal') && path !== '/portal/login');
  const isAdminConsole = inSection('/admin') && path !== '/admin/login';
  const isProtectedRoute = isAdminConsole || isCaPracticeOs || isClientPortal;
  const loginPath = isAdminConsole ? '/admin/login' : inSection('/portal') ? '/portal/login' : '/login';
  const redirect = (pathname: string, returnTo?: string) => {
    const url = new URL(pathname, request.url);
    if (returnTo) url.searchParams.set('redirectTo', returnTo);
    const response = NextResponse.redirect(url);
    for (const cookie of supabaseResponse.cookies.getAll()) response.cookies.set(cookie);
    return response;
  };

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return isProtectedRoute ? redirect(loginPath, path) : supabaseResponse;
  }

  const supabase = createServerClient(
    supabaseUrl,
    supabaseKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options));
        },
      },
    }
  );

  // IMPORTANT: Avoid writing any logic between createServerClient and
  // supabase.auth.getUser(). A simple mistake could make it very hard to debug
  // issues with users being randomly logged out.

  let user = null;
  try {
    const {
      data: { user: fetchedUser },
    } = await supabase.auth.getUser();
    user = fetchedUser;
  } catch (err) {
    console.debug('Middleware auth check skipped/failed:', err);
  }

  const isAdminRoute = inSection('/admin') || path === '/admin-login';
  const skipMaintenance = isAdminRoute || inSection('/api') || inSection('/auth') || path === '/maintenance';

  if (!skipMaintenance && await maintenanceEnabled(supabaseUrl, supabaseKey)) {
    return redirect('/maintenance');
  }

  if (isProtectedRoute && !user) {
    return redirect(loginPath, path);
  }

  if (user) {
    const rawRole = user.app_metadata?.role || user.app_metadata?.user_role;
    const shouldResolveRole = isProtectedRoute || path === '/login' || inSection('/register') || path === '/portal/login' || path === '/admin/login';
    const userRow = !rawRole && shouldResolveRole
      ? (await supabase.from('users').select('role').eq('id', user.id).maybeSingle()).data
      : null;
    const role = normalizeRole(rawRole || userRow?.role) ?? 'CLIENT';
    const dashboardPath = getDashboardPathForRole(role);
    const isPublicRoute = isPublicPath(path);

    if (isPublicRoute && (path === '/login' || inSection('/register') || path === '/portal/login' || path === '/admin/login')) {
      if (path !== '/admin/login' || role === 'SUPER_ADMIN' || !(await maintenanceEnabled(supabaseUrl, supabaseKey))) {
        return redirect(dashboardPath);
      }
      return redirect('/maintenance');
    }

    if (role === 'CLIENT' && isCaPracticeOs) {
      return redirect(dashboardPath);
    }

    if (role !== 'CLIENT' && isClientPortal) {
      return redirect(dashboardPath);
    }

    if (role !== 'SUPER_ADMIN' && isAdminConsole) {
      return redirect(dashboardPath);
    }
  }

  // IMPORTANT: You *must* return the supabaseResponse object as it is.
  return supabaseResponse;
}
