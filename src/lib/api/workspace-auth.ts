import type { NextRequest } from 'next/server';
import { requireAuth } from '@/lib/backend/supabase';
import { unauthorized, forbidden } from '@/lib/backend/errors';
import { getSessionUser } from './server-auth';

// Limit support for Supabase sessions to workspace APIs scoped by the authenticated user.
export async function requireWorkspaceAuth(request: NextRequest) {
  if (request.method !== 'GET' && request.headers.get('sec-fetch-site') === 'cross-site') {
    throw forbidden('Cross-site requests are not allowed');
  }
  const session = await getSessionUser(request);
  if (session) return { userId:session.userId, roles:[session.role], supabase:session.supabase };
  if (request.headers.has('authorization')) return requireAuth(request);
  throw unauthorized('Sign in to continue');
}
