import { NextRequest } from 'next/server';
import { fail, ok } from '@/lib/backend/response';
import { requireWorkspaceAuth as requireAuth } from '@/lib/api/workspace-auth';
import { getSessions, revokeSessions } from '@/lib/backend/auth-service';

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAuth(request);

    if ('supabase' in auth) return ok({ sessions: [], provider: 'supabase' }, 'Supabase session');
    const sessions = await getSessions(auth.userId);

    return ok({ sessions }, 'Sessions fetched');
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAuth(request);
    const body = await request.json().catch(() => ({}));

    if ('supabase' in auth) {
      if (body.scope !== 'others') return Response.json({ error: 'Choose other devices.' }, {status:400});
      const { error } = await auth.supabase.auth.signOut({scope:'others'});
      if (error) throw error;
      return ok({}, 'Signed out other devices');
    }
    await revokeSessions(auth.userId, body.sessionId);

    return ok({}, 'Session(s) revoked');
  } catch (error) {
    return fail(error);
  }
}
