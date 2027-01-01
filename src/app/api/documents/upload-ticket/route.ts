import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/api/server-auth';
import { getServiceClient } from '@/lib/backend/supabase';
import { rateLimit } from '@/lib/backend/rate-limit';

// Larger files go directly to Storage to stay within Vercel's request limit.
export async function POST(request: NextRequest) {
  const auth = await getSessionUser(request);
  if (!auth || auth.role !== 'CLIENT') return NextResponse.json({ error: 'Client sign-in required.' }, { status: 403 });
  if (!rateLimit('upload-ticket:' + auth.userId, 10, 60000)) {
    return NextResponse.json({ error: 'Try again in a minute.' }, { status: 429 });
  }
  const input = await request.json().catch(() => null);
  const ext = new Map([['application/pdf', 'pdf'], ['image/png', 'png'], ['image/jpeg', 'jpg']]).get(input?.type);
  if (!ext || !Number.isSafeInteger(input?.size) || input.size <= 0 || input.size > 10 * 1024 * 1024) {
    return NextResponse.json({ error: 'Choose a PDF, JPG or PNG up to 10 MB.' }, { status: 400 });
  }
  const path = auth.userId + '/vault/' + crypto.randomUUID() + '.' + ext;
  const { data, error } = await getServiceClient().storage.from('documents').createSignedUploadUrl(path);
  if (error || !data?.token) return NextResponse.json({ error: 'Could not prepare your upload.' }, { status: 503 });
  return NextResponse.json({ path, token: data.token }, { headers: { 'Cache-Control': 'private, no-store' } });
}
