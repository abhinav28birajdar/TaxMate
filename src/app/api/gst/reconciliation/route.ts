import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionUser } from '@/lib/api/server-auth';
import { getServiceClient } from '@/lib/backend/supabase';
import { gstin, maxCsvLength, outcomes, type ReconciliationItem, type ReconciliationSummary } from '@/lib/gst/reconciliation-types';
import { reconcileGstInvoices, ReconciliationInputError } from '@/lib/gst/reconcile';

export const dynamic = 'force-dynamic';

const uuid = z.string().uuid();
const summaryFields = 'id, client_id, period, recipient_gstin, counts, created_at, clients!inner(assigned_ca_id)';
const reviewFields = 'item_index, decision, note, updated_at';
const createInput = z.object({
  requestId: uuid,
  clientId: uuid,
  period: z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/),
  recipientGstin: gstin,
  purchase: z.string().min(1).max(maxCsvLength),
  gstr2b: z.string().min(1).max(maxCsvLength),
});
const reviewInput = z.object({
  runId: uuid,
  itemIndex: z.number().int().min(0).max(1999),
  decision: z.enum(['accepted', 'investigate']),
  note: z.string().trim().max(1000).default(''),
});
type Database = ReturnType<typeof getServiceClient>;
type Run = ReconciliationSummary & { results: ReconciliationItem[] };

function fail(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

async function withPractitioner(request: NextRequest, action: (owner: string, db: Database) => Promise<NextResponse>) {
  try {
    const auth = await getSessionUser(request);
    if (!auth) return fail('Unauthorized', 401);
    if (!auth.isCAOrStaff) return fail('Forbidden', 403);
    return await action(auth.userId, getServiceClient());
  } catch (error) {
    if (error instanceof ReconciliationInputError) return fail(error.message, 400);
    console.error('GST reconciliation request failed:', (error as { code?: string })?.code || 'unexpected');
    return fail('Unable to complete the reconciliation request.', 500);
  }
}

async function loadRun(db: Database, owner: string, id: string) {
  const { data, error } = await db.from('gst_reconciliation').select(summaryFields + ', results')
    .eq('owner_id', owner).eq('clients.assigned_ca_id', owner).eq('id', id).maybeSingle().returns<Run | null>();
  if (error) throw error;
  return data;
}

export async function GET(request: NextRequest) {
  return withPractitioner(request, async (owner, db) => {
    const id = request.nextUrl.searchParams.get('id');
    if (id !== null) {
      if (!uuid.safeParse(id).success) return fail('Invalid reconciliation run.', 400);
      const run = await loadRun(db, owner, id);
      if (!run) return fail('Reconciliation run not found.', 404);
      const reviews = [];
      for (let start = 0; start < run.results.length; start += 500) {
        const { data, error } = await db.from('gst_reconciliation_reviews').select(reviewFields)
          .eq('owner_id', owner).eq('run_id', id).order('item_index').range(start, start + 499);
        if (error) throw error;
        reviews.push(...(data || []));
        if (!data || data.length < 500) break;
      }
      return NextResponse.json({ success: true, run, reviews });
    }

    const page = z.coerce.number().int().min(1).max(100000).safeParse(request.nextUrl.searchParams.get('page') ?? 1);
    if (!page.success) return fail('Invalid reconciliation page.', 400);
    const start = (page.data - 1) * 25;
    const { data, count, error } = await db.from('gst_reconciliation').select(summaryFields, { count: 'exact' })
      .eq('owner_id', owner).eq('clients.assigned_ca_id', owner)
      .order('created_at', { ascending: false }).order('id', { ascending: false }).range(start, start + 24);
    if (error) throw error;
    return NextResponse.json({ success: true, runs: data ?? [], total: count ?? 0, pageSize: 25 });
  });
}

export async function POST(request: NextRequest) {
  return withPractitioner(request, async (owner, db) => {
    const input = createInput.safeParse(await request.json().catch(() => null));
    if (!input.success) return fail('Select an assigned client, enter a valid GSTIN and period, and upload both template files.', 400);
    const params = input.data;
    const { data: client, error: clientError } = await db.from('clients').select('id')
      .eq('id', params.clientId).eq('assigned_ca_id', owner).maybeSingle();
    if (clientError) throw clientError;
    if (!client) return fail('Reconciliation is available for clients assigned to you.', 403);

    const digest = createHash('sha256').update(JSON.stringify(params)).digest('hex');
    async function previousResponse() {
      const { data, error } = await db.from('gst_reconciliation').select('id, input_digest')
        .eq('owner_id', owner).eq('request_id', params.requestId).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      if (data.input_digest !== digest) return fail('This request was already used with different files.', 409);
      return NextResponse.json({ success: true, id: data.id });
    }
    const existing = await previousResponse();
    if (existing) return existing;

    const results = reconcileGstInvoices(params.purchase, params.gstr2b);
    const counts = Object.fromEntries(outcomes.map(outcome => [outcome, 0]));
    for (const result of results) counts[result.outcome]++;
    const { data, error } = await db.from('gst_reconciliation').insert({
      owner_id: owner, client_id: params.clientId, request_id: params.requestId, input_digest: digest,
      recipient_gstin: params.recipientGstin, period: params.period, counts, results,
    }).select('id').single();
    if (error?.code === '23505') return await previousResponse() ?? fail('The run is already being saved.', 409);
    if (error) throw error;
    return NextResponse.json({ success: true, id: data.id }, { status: 201 });
  });
}

export async function PATCH(request: NextRequest) {
  return withPractitioner(request, async (owner, db) => {
    const input = reviewInput.safeParse(await request.json().catch(() => null));
    if (!input.success) return fail('Select a valid review action and note.', 400);
    const value = input.data;
    const run = await loadRun(db, owner, value.runId);
    const item = run?.results[value.itemIndex];
    if (!item) return fail('Reconciliation item not found.', 404);
    if (item.outcome === 'matched') return fail('Exact matches do not require a discrepancy review.', 400);

    const { data, error } = await db.from('gst_reconciliation_reviews').upsert({
      owner_id: owner, run_id: value.runId, item_index: value.itemIndex,
      decision: value.decision, note: value.note, updated_at: new Date().toISOString(),
    }, { onConflict: 'owner_id,run_id,item_index' }).select(reviewFields).single();
    if (error) throw error;
    return NextResponse.json({ success: true, review: data });
  });
}
