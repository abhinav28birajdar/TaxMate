import { NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

jest.mock('@supabase/ssr', () => ({ createServerClient: jest.fn() }));

describe('middleware with an unavailable Supabase configuration', () => {
  const environment: NodeJS.Dict<string> = process.env;
  const originalUrl = environment.NEXT_PUBLIC_SUPABASE_URL;

  beforeEach(() => { delete environment.NEXT_PUBLIC_SUPABASE_URL; });
  afterEach(() => {
    if (originalUrl === undefined) delete environment.NEXT_PUBLIC_SUPABASE_URL;
    else environment.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
  });

  it.each([
    ['/ca/accounting', '/login'],
    ['/portal/documents', '/portal/login'],
    ['/admin/dashboard', '/admin/login'],
  ])('redirects protected path %s to %s', async (path, login) => {
    const result = await updateSession(new NextRequest('https://taxmate.example' + path));
    expect(result.status).toBe(307);
    const destination = new URL(result.headers.get('location')!);
    expect(destination.pathname).toBe(login);
    expect(destination.searchParams.get('redirectTo')).toBe(path);
  });

  it.each(['/login', '/ca/example-practitioner'])('keeps %s public', async path => {
    const result = await updateSession(new NextRequest('https://taxmate.example' + path));
    expect(result.status).toBe(200);
    expect(result.headers.get('location')).toBeNull();
  });
});
