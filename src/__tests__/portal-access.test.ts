import { NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { updateSession } from '@/lib/supabase/middleware';
import { CA_PRACTICE_SUBPATHS, LEGACY_CA_ROUTES } from '@/lib/auth-routing';

jest.mock('@supabase/ssr', () => ({ createServerClient: jest.fn() }));

const env = process.env;
const originalFetch = global.fetch;
const getUser = jest.fn();
const dbRole = jest.fn();
const request = (path: string) => updateSession(new NextRequest('https://taxmate.example' + path));
const redirectPath = (response: Response) => new URL(response.headers.get('location')!).pathname;

beforeAll(() => {
  process.env = { ...env, NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test', NEXT_PUBLIC_MAINTENANCE_MODE: 'false' };
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => [] });
  (createServerClient as jest.Mock).mockReturnValue({
    auth: { getUser },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: dbRole }) }) }),
  });
});
afterAll(() => { process.env = env; global.fetch = originalFetch; });

test.each([...LEGACY_CA_ROUTES, ...CA_PRACTICE_SUBPATHS.map(name => '/ca/' + name),
  '/admin/payments', '/client/dashboard', '/portal/invoices'])('requires a session on %s', async path => {
  getUser.mockResolvedValueOnce({ data: { user: null } });
  const response = await request(path);
  expect(response.status).toBe(307);
  expect(redirectPath(response)).toBe(path.startsWith('/admin/') ? '/admin/login' :
    path.startsWith('/portal/') ? '/portal/login' : '/login');
  expect(new URL(response.headers.get('location')!).searchParams.get('redirectTo')).toBe(path);
});

test.each(['/ca/sample-practice','/login','/portal/login','/admin/login','/privacy-policy','/'])(
  'keeps public entry point %s accessible', async path => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await request(path)).status).toBe(200);
  }
);

test('ignores editable role claims and uses the server record', async () => {
  getUser.mockResolvedValueOnce({ data: { user: { id: 'client', user_metadata: { role: 'SUPER_ADMIN' } } } });
  dbRole.mockResolvedValueOnce({ data: { role: 'CLIENT' } });
  expect(redirectPath(await request('/admin/dashboard'))).toBe('/portal/dashboard');
});

test.each([
  ['CA', '/ca/accounting', ''], ['CLIENT', '/portal/invoices', ''],
  ['ADMIN', '/admin/payments', ''], ['FIRM_ADMIN', '/admin/payments', '/ca/dashboard'],
  ['STAFF', '/client/payments', '/ca/dashboard'], ['CLIENT', '/ca/accounting', '/portal/dashboard'],
])('routes %s on %s correctly', async (role, path, destination) => {
  getUser.mockResolvedValueOnce({ data: { user: { id: 'user', app_metadata: { role } } } });
  const response = await request(path);
  if (destination) expect(redirectPath(response)).toBe(destination);
  else expect(response.status).toBe(200);
});
