import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { accountingError, withAccountingSession } from '@/lib/accounting/server';
import { voucherInput } from '@/lib/accounting/schema';
import type { getServiceClient } from '@/lib/backend/supabase';

export const dynamic = 'force-dynamic';

const selection = 'id, legacy_id, voucher_number, entry_date, description, amount::text, status, created_at, debit:chart_of_accounts!journal_debit_account_fk(name), credit:chart_of_accounts!journal_credit_account_fk(name)';
const voucherId = z.string().regex(/^[a-z0-9-]{1,80}$/i);
const pageSize = 100;

interface VoucherRow {
  id: string;
  legacy_id: string | null;
  voucher_number: string;
  entry_date: string;
  description: string;
  amount: string;
  status: 'draft' | 'posted';
  created_at: string;
  debit: { name: string };
  credit: { name: string };
}

function toVoucher(row: VoucherRow) {
  return {
    id: row.legacy_id || row.id,
    voucherNumber: row.voucher_number,
    date: row.entry_date,
    description: row.description,
    debitAccount: row.debit.name,
    creditAccount: row.credit.name,
    amount: row.amount,
    status: row.status,
    createdAt: row.created_at,
  };
}

type Database = ReturnType<typeof getServiceClient>;

async function voucherResponse(db: Database, owner: string, options: {
  page?: number;
  account?: string;
  changed?: string;
  status?: number;
} = {}) {
  const page = options.page || 1;
  const start = (page - 1) * pageSize;
  let query = db.from('journal_entries').select(selection, { count: 'exact' })
    .eq('owner_id', owner).is('deleted_at', null);
  if (options.account) {
    query = query.or(`debit_account_id.eq.${options.account},credit_account_id.eq.${options.account}`)
      .eq('status', 'posted');
  }
  const { data, count, error } = await query
    .order('entry_date', { ascending: false }).order('id', { ascending: false })
    .range(start, start + pageSize - 1).returns<VoucherRow[]>();
  if (error) throw error;

  let entry;
  if (options.changed) {
    const result = await db.from('journal_entries').select(selection)
      .eq('owner_id', owner).eq('id', options.changed).is('deleted_at', null)
      .single().returns<VoucherRow>();
    if (result.error) throw result.error;
    entry = toVoucher(result.data);
  }

  return NextResponse.json({
    success: true, entries: (data || []).map(toVoucher), entry, total: count ?? 0, pageSize,
  }, { status: options.status ?? 200 });
}

export async function GET(request: NextRequest) {
  return withAccountingSession(request, async (owner, db) => {
    const params = request.nextUrl.searchParams;
    const page = z.coerce.number().int().min(1).max(100000).safeParse(params.get('page') ?? 1);
    const account = z.string().uuid().nullable().safeParse(params.get('account'));
    if (!page.success || !account.success) return accountingError('Invalid journal filter.', 400);
    return voucherResponse(db, owner, { page: page.data, account: account.data ?? undefined });
  });
}

export async function POST(request: NextRequest) {
  return withAccountingSession(request, async (owner, db) => {
    const parsed = voucherInput.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return accountingError(
      'Provide a valid date, description, different accounts and a positive amount with up to two decimal places.', 400,
    );
    const value = parsed.data;
    const { data, error } = await db.rpc('save_accounting_voucher', {
      p_owner: owner, p_request_id: value.requestId ?? randomUUID(), p_date: value.date,
      p_description: value.description, p_debit: value.debitAccount, p_credit: value.creditAccount,
      p_amount: value.amount, p_status: value.status,
    });
    if (error?.code === '22023') return accountingError(error.message, 400);
    if (error?.code === '23505') return accountingError('This voucher request was already used.', 409);
    if (error) throw error;
    return voucherResponse(db, owner, { changed: data, status: 201 });
  });
}

async function updateDraft(request: NextRequest, id: string, action: 'post' | 'delete') {
  return withAccountingSession(request, async (owner, db) => {
    const idColumn = z.string().uuid().safeParse(id).success ? 'id' : 'legacy_id';
    const now = new Date().toISOString();
    const update = action === 'post' ? { status: 'posted', posted_at: now } : { deleted_at: now };
    const { data, error } = await db.from('journal_entries').update(update).eq('owner_id', owner)
      .eq(idColumn, id).eq('status', 'draft').is('deleted_at', null).select('id').maybeSingle();
    if (error) throw error;
    if (!data) {
      const current = await db.from('journal_entries').select('id, status, deleted_at')
        .eq('owner_id', owner).eq(idColumn, id).maybeSingle();
      if (current.error) throw current.error;
      if (current.data?.status === 'posted') {
        if (action === 'post') return voucherResponse(db, owner, { changed: current.data.id });
        return accountingError('Posted vouchers are permanent. Record a reversing entry to correct a posting.', 409);
      }
      if (action === 'delete' && current.data?.deleted_at) return voucherResponse(db, owner);
      return accountingError('Journal voucher not found.', 404);
    }
    return voucherResponse(db, owner, action === 'post' ? { changed: data.id } : {});
  });
}

export async function PATCH(request: NextRequest) {
  const parsed = z.object({ id: voucherId, status: z.literal('posted') })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return accountingError('Specify a voucher to post.', 400);
  return updateDraft(request, parsed.data.id, 'post');
}

export async function DELETE(request: NextRequest) {
  const id = voucherId.safeParse(request.nextUrl.searchParams.get('id'));
  if (!id.success) return accountingError('Specify a draft voucher to delete.', 400);
  return updateDraft(request, id.data, 'delete');
}
