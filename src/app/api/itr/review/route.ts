import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionUser } from '@/lib/api/server-auth';
import { getServiceClient } from '@/lib/backend/supabase';

export const dynamic = 'force-dynamic';

const reviewInput = z.object({
  id: z.string().uuid(),
  updatedAt: z.string().datetime({ offset: true }),
  action: z.enum(['request', 'reopen', 'approve', 'changes']),
  note: z.string().trim().min(1).max(2000).optional(),
});

export async function POST(request: NextRequest) {
  const auth = await getSessionUser(request);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const input = reviewInput.safeParse(await request.json().catch(() => null));
  if (!input.success || (input.data.action === 'changes' && !input.data.note)) {
    return NextResponse.json({ error: 'Review details are incomplete.' }, { status: 400 });
  }

  const { id, action, updatedAt, note } = input.data;
  const practitioner = action === 'request' || action === 'reopen';
  if (practitioner ? !auth.isCAOrStaff : auth.role !== 'CLIENT') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { data, error } = await getServiceClient().rpc('transition_itr_review', {
    filing_id: id,
    actor_id: auth.userId,
    expected_updated_at: updatedAt,
    review_action: action,
    reviewer_note: note ?? null,
  });
  if (error?.code === 'P0001') return NextResponse.json({ error: error.message }, { status: 409 });
  if (error?.code === '42501') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (error) {
    console.error('ITR review update failed:', error.code);
    return NextResponse.json({ error: 'Could not update return review.' }, { status: 500 });
  }
  if (!data?.id) return NextResponse.json({ error: 'Return not found' }, { status: 404 });
  return NextResponse.json({ success: true, status: data.status, updatedAt: data.updated_at });
}
