import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/api/server-auth';
import { getServiceClient } from '@/lib/backend/supabase';

type AccountingHandler = (owner: string, db: ReturnType<typeof getServiceClient>) => Promise<NextResponse>;

export function accountingError(message: string, status: number) {
  return NextResponse.json({ success: false, error: message }, { status });
}

export async function withAccountingSession(request: NextRequest, handler: AccountingHandler) {
  try {
    const auth = await getSessionUser(request);
    if (!auth) return accountingError('Unauthorized', 401);
    if (!auth.isCAOrStaff) return accountingError('Forbidden', 403);
    return await handler(auth.userId, getServiceClient());
  } catch (error) {
    console.error('Accounting request failed:', (error as { code?: string })?.code || 'unexpected');
    return accountingError('Unable to complete the accounting request.', 500);
  }
}
