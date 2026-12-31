import { rotateRelay } from '@/lib/backend/metered';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get('authorization') !== 'Bearer ' + secret) {
    return new Response(null, {status:401});
  }
  try {
    await rotateRelay();
    return new Response(null, {status:204});
  } catch {
    return new Response(null, {status:503});
  }
}
