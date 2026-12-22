import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { accountingError, withAccountingSession } from '@/lib/accounting/server';
import { accountInput, entryDate, indiaDate } from '@/lib/accounting/schema';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return withAccountingSession(request, async (owner, db) => {
    const params = request.nextUrl.searchParams;
    const dates = z.object({ through: entryDate, from: entryDate.nullable() })
      .refine(({ through, from }) => !from || from <= through)
      .safeParse({ through: params.get('through') ?? indiaDate(), from: params.get('from') });
    if (!dates.success) return accountingError('Select a valid report period.', 400);
    const { through, from } = dates.data;
    const accounts = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await db.rpc('accounting_balances', {
        p_owner: owner, p_through: through, p_from: from,
      }).range(offset, offset + pageSize - 1);
      if (error) throw error;
      accounts.push(...(data || []));
      if (!data || data.length < pageSize) break;
    }
    return NextResponse.json({ success: true, accounts });
  });
}

export async function POST(request: NextRequest) {
  return withAccountingSession(request, async (owner, db) => {
    const input = accountInput.safeParse(await request.json().catch(() => null));
    if (!input.success) return accountingError('Enter an account code, name and category.', 400);
    const { code, name, accountType } = input.data;
    const { error } = await db.from('chart_of_accounts').insert({
      owner_id: owner, code, name, account_type: accountType,
    });
    if (error?.code === '23505') return accountingError('This account code or name is already in use.', 409);
    if (error) throw error;
    return NextResponse.json({ success: true }, { status: 201 });
  });
}

export async function PATCH(request: NextRequest) {
  return withAccountingSession(request, async (owner, db) => {
    const input = accountInput.pick({ code: true, accountType: true }).extend({ id: z.string().uuid() })
      .safeParse(await request.json().catch(() => null));
    if (!input.success) return accountingError('Enter a valid account code and category.', 400);
    const { id, code, accountType } = input.data;
    const { data, error } = await db.from('chart_of_accounts').update({ code, account_type: accountType })
      .eq('owner_id', owner).eq('id', id).is('code', null).select('id').maybeSingle();
    if (error?.code === '23505') return accountingError('This account code is already in use.', 409);
    if (error) throw error;
    if (!data) return accountingError('This imported account has already been classified or is unavailable.', 404);
    return NextResponse.json({ success: true });
  });
}
