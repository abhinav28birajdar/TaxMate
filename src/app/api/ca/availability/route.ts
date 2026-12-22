import { NextRequest, NextResponse } from 'next/server';
import { bookingSettingsSchema, defaultBookingSettings } from '@/lib/booking';
import { getSessionUser } from '@/lib/api/server-auth';
import { getServiceClient } from '@/lib/backend/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await getSessionUser(request);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (auth.role !== 'CA') return NextResponse.json({ error: 'A CA account is required' }, { status: 403 });
  const { data, error } = await getServiceClient().from('ca_booking_settings')
    .select('enabled, slot_minutes, weekly_hours, blocked_dates').eq('ca_id', auth.userId).maybeSingle();
  if (error) return NextResponse.json({ error: 'Could not load your booking schedule' }, { status: 500 });
  return NextResponse.json({ schedule: data ? {
    enabled: data.enabled,
    slotMinutes: data.slot_minutes,
    weeklyHours: data.weekly_hours,
    blockedDates: data.blocked_dates,
  } : defaultBookingSettings });
}

export async function PUT(request: NextRequest) {
  const auth = await getSessionUser(request);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (auth.role !== 'CA') return NextResponse.json({ error: 'A CA account is required' }, { status: 403 });
  const input = bookingSettingsSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: input.error.issues[0]?.message || 'Check your schedule.' }, { status: 400 });

  const { enabled, slotMinutes, weeklyHours, blockedDates } = input.data;
  const { error } = await getServiceClient().from('ca_booking_settings').upsert({
    ca_id: auth.userId,
    enabled,
    slot_minutes: slotMinutes,
    weekly_hours: weeklyHours,
    blocked_dates: [...new Set(blockedDates)].sort(),
    updated_at: new Date().toISOString(),
  }, { onConflict: 'ca_id' });
  if (error) return NextResponse.json({ error: 'Could not save your booking schedule' }, { status: 500 });
  return NextResponse.json({ success: true });
}
