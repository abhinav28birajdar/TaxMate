import { NextRequest, NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/backend/supabase';
import { parseMaintenanceSetting } from '@/lib/maintenance';
import { rateLimit } from '@/lib/backend/rate-limit';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    let isMaintenance = process.env.NEXT_PUBLIC_MAINTENANCE_MODE === 'true';
    const defaultMessage =
      process.env.NEXT_PUBLIC_MAINTENANCE_MESSAGE ||
      'We are performing scheduled maintenance. We will be back shortly.';
    let config = parseMaintenanceSetting(null);

    try {
      const supabase = getServiceClient();
      const { data: settingRow } = await supabase
          .from('system_settings')
          .select('value')
          .eq('key', 'maintenance_mode')
          .maybeSingle();
      config = parseMaintenanceSetting(settingRow?.value);
      isMaintenance ||= config.enabled;
    } catch {
      // Fall back cleanly to environment settings if DB isn't reachable
    }

    return NextResponse.json({
      isMaintenance,
      title: config.title,
      message: config.message || defaultMessage,
      estimatedEnd: config.estimatedResumeAt || null,
      appVersion: process.env.APP_VERSION || '1.0.0',
    });
  } catch (error: any) {
    return NextResponse.json({ isMaintenance: false, error: error.message }, { status: 500 });
  }
}

const emailSchema = z.object({ email: z.string().trim().email().max(254) });

export async function POST(request: NextRequest) {
  const body = emailSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
  }

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  if (!rateLimit(`maintenance:${ip}`, 10, 60_000)) {
    return NextResponse.json({ error: 'Try again in a minute.' }, { status: 429 });
  }

  try {
    const { error } = await getServiceClient().from('maintenance_subscribers').upsert(
      { email: body.data.email.toLowerCase() },
      { onConflict: 'email', ignoreDuplicates: true },
    );
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Maintenance subscription failed:', error);
    return NextResponse.json({ error: 'Unable to save your email. Try again.' }, { status: 500 });
  }
}
