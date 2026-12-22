import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionUser } from '@/lib/api/server-auth';
import { getServiceClient } from '@/lib/backend/supabase';
import { rateLimit } from '@/lib/backend/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await getSessionUser(request);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const db = getServiceClient();
  const { data, error } = await db.from('consultation_invites')
    .select('id, appointment_id, caller_id, expires_at').eq('recipient_id', auth.userId)
    .eq('status', 'RINGING').gt('expires_at', new Date().toISOString()).order('updated_at', { ascending: false }).limit(5);
  if (error) return NextResponse.json({ error: 'Could not load incoming calls' }, { status: 500 });
  if (!data?.length) return NextResponse.json({ invites: [] });

  const [{ data: callers }, { data: active }] = await Promise.all([
    db.from('users').select('id, name').in('id', [...new Set(data.map((row) => row.caller_id))]),
    db.from('appointments').select('id, title').in('id', data.map((row) => row.appointment_id)).eq('status', 'CONFIRMED'),
  ]);
  const names = new Map((callers || []).map((value) => [value.id, value.name]));
  const appointments = new Map((active || []).map((value) => [value.id, value.title]));
  return NextResponse.json({ invites: data.filter((invite) => appointments.has(invite.appointment_id)).map((invite) => ({
    id: invite.id,
    caller: names.get(invite.caller_id) || 'Consultation participant',
    appointment: appointments.get(invite.appointment_id) || 'Tax consultation',
    expiresAt: invite.expires_at,
  })) });
}

export async function POST(request: NextRequest) {
  const auth = await getSessionUser(request);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const input = z.object({ appointmentId: z.string().uuid() }).safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: 'Select a consultation' }, { status: 400 });
  if (!rateLimit(`consultation-ring:${auth.userId}`, 6, 60_000)) return NextResponse.json({ error: 'Try again in a minute' }, { status: 429 });

  const { data, error } = await getServiceClient().rpc('ring_consultation', { appointment_key: input.data.appointmentId, actor_id: auth.userId });
  if (error?.code === 'P0001') return NextResponse.json({ error: error.message }, { status: 409 });
  if (error) return NextResponse.json({ error: 'Could not send the call invitation' }, { status: 500 });
  if (!data?.id) return NextResponse.json({ error: 'A confirmed consultation must be within its call window' }, { status: 409 });
  return NextResponse.json({ success: true }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const auth = await getSessionUser(request);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const input = z.object({ id: z.string().uuid(), decision: z.enum(['ACCEPTED', 'DECLINED']) }).safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: 'Invalid invitation response' }, { status: 400 });

  const { data, error } = await getServiceClient().from('consultation_invites')
    .update({ status: input.data.decision, updated_at: new Date().toISOString() })
    .eq('id', input.data.id).eq('recipient_id', auth.userId).eq('status', 'RINGING')
    .gt('expires_at', new Date().toISOString()).select('appointment_id').maybeSingle();
  if (error) return NextResponse.json({ error: 'Could not respond to the call' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'This invitation is no longer available' }, { status: 409 });
  return NextResponse.json({ appointmentId: data.appointment_id });
}
