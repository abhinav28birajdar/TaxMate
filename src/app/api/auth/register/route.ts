import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { registerSchema } from '@/lib/validators/auth';
import { rateLimit } from '@/lib/backend/rate-limit';

export async function POST(request: NextRequest) {
  const input = registerSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({success:false,error:'Invalid registration details.'},{status:400});
  const { email, password, name, role, phone, icaiNumber, companyName } = input.data;
  const ip = request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
  const limited = () => NextResponse.json({success:false,error:'Too many verification requests. Check your inbox and try later.'},{status:429});
  if (!rateLimit('signup:' + ip, 5, 60000)) return limited();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const origin = process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL);
  const unavailable = () => NextResponse.json({success:false,error:'Registration is temporarily unavailable.'},{status:503});
  if (!url || !key || !origin) return unavailable();
  try {
    // GoTrue owns credentials and sends the confirmation. The provisioning trigger
    // creates all workspace records in the same transaction as the identity.
    const client = createClient(url, key, {auth: {persistSession:false, autoRefreshToken:false}});
    const { error, data } = await client.auth.signUp({
      email:email.trim().toLowerCase(), password,
      options: {data:{name,role,phone,icaiNumber,firmName:companyName}, emailRedirectTo:new URL('/auth/callback',origin).href},
    });
    if (error?.status === 429) return limited();
    if (error && error.code !== 'user_already_exists') return unavailable();
    return NextResponse.json({success:true, message:data.session ? 'You can now sign in.' : 'Check your inbox for next steps.'},{status:202});
  } catch { return unavailable(); }
}
