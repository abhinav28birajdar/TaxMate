import { NextRequest, NextResponse } from 'next/server';
import { AccessToken } from 'livekit-server-sdk';
import { z } from 'zod';
import { getResolvedClientIdsForUser, getSessionUser } from '@/lib/api/server-auth';
import { getServiceClient } from '@/lib/backend/supabase';
import { rateLimit } from '@/lib/backend/rate-limit';

export const dynamic = 'force-dynamic';

const tokenRequest = z.object({ appointmentId: z.string().uuid() });

export async function POST(request: NextRequest) {
  try {
    const auth = await getSessionUser(request);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const body = tokenRequest.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: 'A valid appointment is required' }, { status: 400 });
    if (!rateLimit(`livekit:${auth.userId}`, 20, 60_000)) {
      return NextResponse.json({ error: 'Try again in a minute' }, { status: 429 });
    }

    const { data: appointment, error } = await getServiceClient().from('appointments')
      .select('id, ca_id, client_id, status, start_time, end_time, metadata').eq('id', body.data.appointmentId).maybeSingle();
    if (error) throw error;
    const assignedCa = appointment?.ca_id === auth.userId && auth.isCAOrStaff;
    const clientIds = auth.role === 'CLIENT' ? await getResolvedClientIdsForUser(auth.userId) : [];
    if (!appointment || (!assignedCa && !clientIds.includes(appointment.client_id))) {
      return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
    }
    if (!['PENDING', 'CONFIRMED'].includes(String(appointment.status).toUpperCase())) {
      return NextResponse.json({ error: 'This appointment is closed' }, { status: 409 });
    }
    if (appointment.metadata?.public_booking === true && (
      appointment.status !== 'CONFIRMED' || Date.parse(appointment.start_time) - 15 * 60_000 > Date.now() ||
      Date.parse(appointment.end_time) + 30 * 60_000 < Date.now()
    )) {
      return NextResponse.json({ error: 'The room opens 15 minutes before a confirmed consultation.' }, { status: 409 });
    }

    const { LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret, NEXT_PUBLIC_LIVEKIT_URL: url } = process.env;
    if (!key || !secret || !url || !/^wss?:\/\//i.test(url)) {
      return NextResponse.json({ error: 'Live consultations are unavailable. Use the appointment meeting link if one was provided.' }, { status: 503 });
    }

    const token = new AccessToken(key, secret, {
      identity: auth.userId,
      name: assignedCa ? 'Chartered Accountant' : 'Client',
      ttl: '10m',
    });
    token.addGrant({ room: `appointment-${appointment.id}`, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true });
    return NextResponse.json({ token: await token.toJwt(), url }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('LiveKit token request failed:', error);
    return NextResponse.json({ error: 'Unable to join this appointment' }, { status: 500 });
  }
}
