import { createHmac } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/api/server-auth';
import { getServiceClient } from '@/lib/backend/supabase';

export async function POST(request: NextRequest) {
  const actor = await getSessionUser(request);
  if (!actor) return NextResponse.json({error:'Sign in to join.'},{status:401});
  const { id } = await request.json().catch(() => ({})) || {};
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) return NextResponse.json({error:'Choose an appointment.'},{status:400});
  const {data: row} = await getServiceClient().from('appointments')
    .select('id,ca_id,client_id,status,start_time,end_time').eq('id',id).maybeSingle();
  const host = actor.isCAOrStaff && row?.ca_id === actor.userId;
  if (!row || (!host && !(actor.role === 'CLIENT' && actor.userId === row.client_id))) {
    return NextResponse.json({error:'Appointment unavailable.'},{status:404});
  }
  if (row.status !== 'CONFIRMED' || Date.now() < Date.parse(row.start_time)-900000 || Date.now() > Date.parse(row.end_time)+1800000) {
    return NextResponse.json({error:'Join a confirmed appointment from 15 minutes before its start until 30 minutes after it ends.'},{status:409});
  }
  const secret = process.env.JWT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return NextResponse.json({error:'Calling is unavailable.'},{status:503});
  const room = createHmac('sha256',secret).update(['taxmate-call',row.id,row.ca_id,row.client_id,row.start_time].join(':')).digest('hex');
  return NextResponse.json({room,host,expires:Date.parse(row.end_time)+1800000},{headers:{'Cache-Control':'no-store'}});
}
