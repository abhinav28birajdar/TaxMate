import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getServiceClient } from '@/lib/backend/supabase';
import { canAccessClientRecord, getResolvedClientIdsForUser, getSessionUser } from '@/lib/api/server-auth';

export const dynamic = 'force-dynamic';

const forms = ['GSTR_1', 'GSTR_3B', 'GSTR_9'] as const;
const statuses = ['NOT_STARTED', 'DOCUMENT_COLLECTION', 'IN_PROGRESS', 'UNDER_REVIEW',
  'SUBMITTED', 'ACKNOWLEDGED', 'COMPLETED', 'CANCELLED'] as const;
const statusInput = z.string().trim().transform(value => value.toUpperCase().replaceAll('-', '_'))
  .pipe(z.enum(statuses));
const amount = z.union([z.number().finite(), z.string()]).transform(String)
  .pipe(z.string().regex(/^(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?$/));
const details = z.object({
  month: z.number().int().min(1).max(12).optional(),
  dueDate: z.string().date().nullable().optional(),
  documents: z.array(z.string().max(500)).max(100).optional(),
  totalInvoice: amount.optional(),
  totalTax: amount.optional(),
  totalITC: amount.optional(),
  notes: z.string().max(10000).optional(),
  status: statusInput.optional(),
});
const createInput = details.extend({
  clientId: z.string().uuid().optional(),
  client_id: z.string().uuid().optional(),
  caId: z.string().uuid().optional(),
  gstrType: z.enum(forms).default('GSTR_1'),
  year: z.union([z.string(), z.number().int()]).transform(String).pipe(z.string().regex(/^\d{4}(?:-\d{2,4})?$/)).optional(),
});
const updateInput = details.extend({
  id: z.string().uuid(),
  filingDate: z.string().date().nullable().optional(),
});

function failure(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

function metadataFields(input: z.infer<typeof details>) {
  return Object.fromEntries(Object.entries({
    month: input.month, dueDate: input.dueDate, documents: input.documents,
    total_invoice: input.totalInvoice, total_tax: input.totalTax, total_itc: input.totalITC, notes: input.notes,
  }).filter(([, value]) => value !== undefined));
}

function formatGstRecord(item: any) {
  return {
    id: item.id,
    clientId: item.client_id,
    caId: item.ca_id,
    dueDate: item.metadata?.dueDate ?? item.submission_date ?? null,
    gstrType: item.filing_type,
    status: item.status?.toLowerCase().replaceAll('_', '-'),
    year: item.financial_year,
    month: item.metadata?.month ?? 1,
    filingDate: item.submission_date,
    totalInvoice: item.metadata?.total_invoice ?? 0,
    totalTax: item.metadata?.total_tax ?? item.tax_payable ?? 0,
    totalITC: item.metadata?.total_itc ?? 0,
    notes: item.metadata?.notes ?? '',
    documents: item.metadata?.documents ?? item.documents_collected ?? [],
  };
}

export async function GET(request: NextRequest) {
  try {
    const auth = await getSessionUser(request);
    if (!auth) return failure('Unauthorized', 401);

    const params = request.nextUrl.searchParams;
    const filters = z.object({
      caId: z.string().uuid().nullable(),
      clientId: z.string().uuid().nullable(),
      status: statusInput.optional(),
    }).safeParse({
      caId: params.get('caId'), clientId: params.get('clientId'),
      status: params.get('status') === 'all' ? undefined : params.get('status') ?? undefined,
    });
    if (!filters.success) return failure('Invalid GST filter.', 400);

    const { caId, clientId, status } = filters.data;
    const db = getServiceClient();
    let query = db.from('tax_filings').select('*').in('filing_type', forms)
      .order('created_at', { ascending: false });

    if (auth.role === 'CLIENT') {
      const clientIds = await getResolvedClientIdsForUser(auth.userId);
      if (clientId && !clientIds.includes(clientId)) return failure('Forbidden', 403);
      query = query.in('client_id', clientId ? [clientId] : clientIds);
    } else if (!auth.isAdmin) {
      if (caId && caId !== auth.userId) return failure('Forbidden', 403);
      query = query.eq('ca_id', auth.userId);
    }

    if (caId) query = query.eq('ca_id', caId);
    if (clientId && auth.role !== 'CLIENT') query = query.eq('client_id', clientId);
    if (status) query = query.eq('status', status);
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ success: true, data: (data || []).map(formatGstRecord) });
  } catch (error) {
    console.error('GST listing failed:', (error as { code?: string })?.code || 'unexpected');
    return failure('Failed to fetch GST records.', 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getSessionUser(request);
    if (!auth) return failure('Unauthorized', 401);
    if (!auth.isCAOrStaff) return failure('Forbidden', 403);
    const parsed = createInput.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return failure('Enter a valid GST form, client, filing period and amount.', 400);
    const input = parsed.data;
    const clientId = input.clientId ?? input.client_id;
    if (!clientId) return failure('Select a client.', 400);
    if (!(await canAccessClientRecord(auth, clientId))) return failure('Forbidden', 403);
    if (input.caId && input.caId !== auth.userId && !auth.isAdmin) return failure('Forbidden', 403);
    const db = getServiceClient();
    const { data, error } = await db.from('tax_filings').insert({
      client_id: clientId,
      ca_id: input.caId ?? auth.userId,
      filing_type: input.gstrType,
      financial_year: input.year ?? new Intl.DateTimeFormat('en-IN', { year: 'numeric', timeZone: 'Asia/Kolkata' }).format(),
      status: input.status ?? 'NOT_STARTED',
      ...(input.totalTax === undefined ? {} : { tax_payable: input.totalTax }),
      metadata: metadataFields(input),
    }).select().single();
    if (error) throw error;
    return NextResponse.json({ success: true, data: formatGstRecord(data) }, { status: 201 });
  } catch (error) {
    console.error('GST creation failed:', (error as { code?: string })?.code || 'unexpected');
    return failure('Failed to create GST record.', 500);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await getSessionUser(request);
    if (!auth) return failure('Unauthorized', 401);
    if (!auth.isCAOrStaff) return failure('Forbidden', 403);
    const parsed = updateInput.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return failure('Enter a valid GST status, date or amount.', 400);
    const input = parsed.data;
    const db = getServiceClient();
    let lookup = db.from('tax_filings').select('metadata, updated_at').eq('id', input.id).in('filing_type', forms);
    if (!auth.isAdmin) lookup = lookup.eq('ca_id', auth.userId);
    const { data: existing, error: lookupError } = await lookup.maybeSingle();
    if (lookupError) throw lookupError;
    if (!existing) return failure('GST filing not found.', 404);

    let update = db.from('tax_filings').update({
      ...(input.status === undefined ? {} : { status: input.status }),
      ...(input.filingDate === undefined ? {} : { submission_date: input.filingDate }),
      ...(input.totalTax === undefined ? {} : { tax_payable: input.totalTax }),
      metadata: { ...existing.metadata, ...metadataFields(input) },
      updated_at: new Date().toISOString(),
    }).eq('id', input.id).in('filing_type', forms);
    if (!auth.isAdmin) update = update.eq('ca_id', auth.userId);
    update = existing.updated_at ? update.eq('updated_at', existing.updated_at) : update.is('updated_at', null);
    const { data, error } = await update.select().maybeSingle();
    if (error) throw error;
    if (!data) return failure('This GST filing changed. Refresh and try again.', 409);
    return NextResponse.json({ success: true, data: formatGstRecord(data) });
  } catch (error) {
    console.error('GST update failed:', (error as { code?: string })?.code || 'unexpected');
    return failure('Failed to update GST record.', 500);
  }
}
