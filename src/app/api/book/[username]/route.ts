import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { addBookingDays, bookingDate, bookingSettingsSchema, defaultBookingSettings, getAvailableSlots, startOfBookingDate } from '@/lib/booking';
import { getSessionUser } from '@/lib/api/server-auth';
import { getServiceClient } from '@/lib/backend/supabase';
import { rateLimit } from '@/lib/backend/rate-limit';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ username: string }> };
const bookingInput = z.object({ startTime: z.string().datetime(), expectedFee: z.number().finite().min(0), notes: z.string().trim().max(1000).optional() });

async function findPractitioner(username: string) {
  if (!/^[a-zA-Z0-9-]{1,96}$/.test(username)) return null;
  const field = z.string().uuid().safeParse(username).success ? 'user_id' : 'slug';
  const db = getServiceClient();
  const { data: profile, error } = await db.from('ca_profiles')
    .select('user_id, firm_name, consultation_fee').eq(field, username).eq('public_profile', true).eq('status', 'APPROVED').maybeSingle();
  if (error) throw error;
  if (!profile) return null;
  const { data: practitioner, error: userError } = await db.from('users')
    .select('name').eq('id', profile.user_id).eq('role', 'CA').eq('status', 'ACTIVE').is('deleted_at', null).maybeSingle();
  if (userError) throw userError;
  if (!practitioner) return null;
  return { id: profile.user_id, name: practitioner.name || profile.firm_name || 'Chartered Accountant', fee: Number(profile.consultation_fee ?? 0) };
}

export async function GET(request: NextRequest, props: Context) {
  const params = await props.params;
  const today = bookingDate();
  const date = request.nextUrl.searchParams.get('date') || today;
  if (!z.string().date().safeParse(date).success || date < today || date > addBookingDays(today, 30)) {
    return NextResponse.json({ error: 'Choose a date within the next 30 days' }, { status: 400 });
  }

  try {
    const practitioner = await findPractitioner(params.username);
    if (!practitioner) return NextResponse.json({ error: 'Practitioner not found' }, { status: 404 });
    const db = getServiceClient();
    const { data: settings, error } = await db.from('ca_booking_settings').select('*').eq('ca_id', practitioner.id).maybeSingle();
    if (error) throw error;
    const schedule = settings ? bookingSettingsSchema.parse({
      enabled: settings.enabled,
      slotMinutes: settings.slot_minutes,
      weeklyHours: settings.weekly_hours,
      blockedDates: settings.blocked_dates,
    }) : defaultBookingSettings;
    if (!schedule.enabled || schedule.blockedDates.includes(date)) {
      return NextResponse.json({ practitioner, enabled: schedule.enabled, slots: [] });
    }

    const { data: appointments, error: calendarError } = await db.from('appointments')
      .select('start_time, end_time').eq('ca_id', practitioner.id).in('status', ['PENDING', 'CONFIRMED'])
      .lt('start_time', startOfBookingDate(addBookingDays(date, 1)).toISOString())
      .gt('end_time', startOfBookingDate(date).toISOString());
    if (calendarError) throw calendarError;
    return NextResponse.json({ practitioner, enabled: true, slots: getAvailableSlots(schedule, date, (appointments || []).map((row) => ({
      startTime: row.start_time,
      endTime: row.end_time,
    }))) });
  } catch (error) {
    console.error('Public availability lookup failed:', error);
    return NextResponse.json({ error: 'Could not load consultation slots' }, { status: 500 });
  }
}

export async function POST(request: NextRequest, props: Context) {
  const params = await props.params;
  const auth = await getSessionUser(request);
  if (!auth) return NextResponse.json({ error: 'Sign in to book a consultation' }, { status: 401 });
  if (auth.role !== 'CLIENT') return NextResponse.json({ error: 'A client account is required' }, { status: 403 });
  const input = bookingInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: 'Select a consultation time' }, { status: 400 });
  if (!rateLimit(`book-consultation:${auth.userId}`, 6, 60_000)) {
    return NextResponse.json({ error: 'Try again in a minute' }, { status: 429 });
  }

  try {
    const practitioner = await findPractitioner(params.username);
    if (!practitioner) return NextResponse.json({ error: 'Practitioner not found' }, { status: 404 });
    const { data, error } = await getServiceClient().rpc('book_ca_slot', {
      practitioner_id: practitioner.id,
      client_user: auth.userId,
      slot_start: input.data.startTime,
      expected_fee: input.data.expectedFee,
      booking_notes: input.data.notes || null,
    });
    if (error?.code === '23P01') return NextResponse.json({ error: 'This slot is unavailable. Choose another time.' }, { status: 409 });
    if (error?.code === 'P0001') return NextResponse.json({ error: error.message }, { status: 409 });
    if (error?.code === '42501') return NextResponse.json({ error: 'An active client account is required.' }, { status: 403 });
    if (error) throw error;
    if (!data?.id) return NextResponse.json({ error: 'Practitioner not found' }, { status: 404 });
    return NextResponse.json({ id: data.id, status: data.status, startTime: data.start_time }, { status: 201 });
  } catch (error) {
    console.error('Consultation booking failed:', error);
    return NextResponse.json({ error: 'Could not book the consultation' }, { status: 500 });
  }
}
