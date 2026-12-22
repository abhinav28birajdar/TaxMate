import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/api/server-auth';

export async function POST(request: NextRequest) {
  if (!(await getSessionUser(request))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json({ error: 'Subscription changes are unavailable' }, { status: 403 });
}
