import { NextRequest, NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/backend/supabase';
import {
  canAccessClientRecord,
  getSessionUser,
} from '@/lib/api/server-auth';

export const dynamic = 'force-dynamic';

const VALID_APPOINTMENT_STATUSES = new Set([
  'PENDING',
  'CONFIRMED',
  'CANCELLED',
  'COMPLETED',
  'NO_SHOW',
]);

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const auth = await getSessionUser(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getServiceClient();
    const { data: appointment, error } = await supabase
      .from('appointments')
      .select('*')
      .eq('id', params.id)
      .maybeSingle();

    if (error || !appointment) {
      return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
    }

    const authorized =
      auth.isAdmin ||
      appointment.ca_id === auth.userId ||
      appointment.created_by === auth.userId ||
      (!appointment.metadata?.public_booking && appointment.client_id ? await canAccessClientRecord(auth, appointment.client_id) : false);

    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json({ success: true, appointment });
  } catch (error: any) {
    console.error('Appointment GET error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to load appointment' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const auth = await getSessionUser(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getServiceClient();
    const { data: existing, error: fetchError } = await supabase
      .from('appointments')
      .select('*')
      .eq('id', params.id)
      .maybeSingle();

    if (fetchError || !existing) {
      return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
    }

    const authorized =
      auth.isAdmin ||
      existing.ca_id === auth.userId ||
      existing.created_by === auth.userId ||
      (!existing.metadata?.public_booking && existing.client_id ? await canAccessClientRecord(auth, existing.client_id) : false);

    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid appointment update' }, { status: 400 });
    const publicBooking = existing.metadata?.public_booking === true;
    const updatePayload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (typeof body.status === 'string') {
      const normalized = body.status.toUpperCase().replace(/[\s-]/g, '_');
      if (!VALID_APPOINTMENT_STATUSES.has(normalized)) {
        return NextResponse.json({ error: 'Invalid appointment status' }, { status: 400 });
      }
      if (publicBooking && normalized !== existing.status) {
        const canConfirm = auth.isAdmin || existing.ca_id === auth.userId;
        const canCancel = ['PENDING', 'CONFIRMED'].includes(existing.status) && normalized === 'CANCELLED';
        const canAdvance = canConfirm && (
          (existing.status === 'PENDING' && normalized === 'CONFIRMED' && Date.parse(existing.start_time) > Date.now()) ||
          (existing.status === 'CONFIRMED' && ['COMPLETED', 'NO_SHOW'].includes(normalized))
        );
        if (!canCancel && !canAdvance) return NextResponse.json({ error: 'This appointment status cannot be changed' }, { status: 409 });
      }
      updatePayload.status = normalized;
    }

    if (typeof body.notes === 'string') {
      updatePayload.notes = body.notes.slice(0, 5000);
    }

    if (typeof body.meetingLink === 'string' && (auth.isAdmin || existing.ca_id === auth.userId)) {
      updatePayload.meeting_link = body.meetingLink.slice(0, 500);
    }

    if (publicBooking && (body.startTime !== undefined || body.endTime !== undefined)) {
      return NextResponse.json({ error: 'Cancel this booking and select a new public slot to reschedule' }, { status: 409 });
    }
    if (typeof body.startTime === 'string') {
      const parsedStart = new Date(body.startTime);
      if (Number.isNaN(parsedStart.getTime())) {
        return NextResponse.json({ error: 'Invalid startTime' }, { status: 400 });
      }
      updatePayload.start_time = parsedStart.toISOString();
    }

    if (typeof body.endTime === 'string') {
      const parsedEnd = new Date(body.endTime);
      if (Number.isNaN(parsedEnd.getTime())) {
        return NextResponse.json({ error: 'Invalid endTime' }, { status: 400 });
      }
      updatePayload.end_time = parsedEnd.toISOString();
    }

    if (!publicBooking && body.metadata && typeof body.metadata === 'object') {
      const metadata = { ...body.metadata };
      delete metadata.public_booking;
      updatePayload.metadata = {
        ...(existing.metadata && typeof existing.metadata === 'object' ? existing.metadata : {}),
        ...metadata,
      };
    }

    const { data: updated, error: updateError } = await supabase
      .from('appointments')
      .update(updatePayload)
      .eq('id', params.id)
      .eq('updated_at', existing.updated_at)
      .select()
      .maybeSingle();

    if (updateError?.code === '23P01') return NextResponse.json({ error: 'This consultation slot is unavailable' }, { status: 409 });
    if (updateError) throw updateError;
    if (!updated) return NextResponse.json({ error: 'The appointment changed. Reload and try again.' }, { status: 409 });

    return NextResponse.json({ success: true, appointment: updated });
  } catch (error: any) {
    console.error('Appointment PATCH error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to update appointment' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const auth = await getSessionUser(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getServiceClient();
    const { data: existing } = await supabase
      .from('appointments')
      .select('*')
      .eq('id', params.id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: 'Appointment not found' }, { status: 404 });
    }

    const authorized =
      auth.isAdmin ||
      existing.ca_id === auth.userId ||
      existing.created_by === auth.userId ||
      (!existing.metadata?.public_booking && existing.client_id ? await canAccessClientRecord(auth, existing.client_id) : false);

    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { data: cancelled, error } = await supabase
      .from('appointments')
      .update({ status: 'CANCELLED', updated_at: new Date().toISOString() })
      .eq('id', params.id)
      .in('status', ['PENDING', 'CONFIRMED', 'CANCELLED'])
      .select()
      .maybeSingle();

    if (error) throw error;
    if (!cancelled) return NextResponse.json({ error: 'This appointment can no longer be cancelled.' }, { status: 409 });

    return NextResponse.json({ success: true, appointment: cancelled });
  } catch (error: any) {
    console.error('Appointment DELETE error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to cancel appointment' },
      { status: 500 }
    );
  }
}

