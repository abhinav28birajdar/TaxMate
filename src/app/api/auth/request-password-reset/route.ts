import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { getServiceClient } from '@/lib/backend/supabase';
import { requestPasswordResetSchema } from '@/lib/validators/auth';
import { generateVerificationToken, sendPasswordResetEmail, createAuditLog } from '@/lib/auth-service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const validation = requestPasswordResetSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid request' },
        { status: 400 }
      );
    }

    if (!process.env.RESEND_FROM_EMAIL || !process.env.NEXT_PUBLIC_APP_URL ||
      !process.env.RESEND_API_KEY || /mock|placeholder/i.test(process.env.RESEND_API_KEY)) {
      return NextResponse.json({ success:false, error:'Password recovery email is unavailable.' }, {status:503});
    }
    const normalizedEmail = validation.data.email.toLowerCase().trim();
    const supabase = getServiceClient();

    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, name, email')
      .eq('email', normalizedEmail)
      .maybeSingle();

    // Never reveal whether the email exists
    if (userError || !user) {
      return NextResponse.json(
        {
          success: true,
          message: 'If your account is eligible, check your inbox for recovery instructions.',
        },
        { status: 200 }
      );
    }

    const resetToken = generateVerificationToken();
    const tokenHash = createHash('sha256').update(resetToken).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await supabase
      .from('verification_tokens')
      .update({ used: true, used_at: new Date().toISOString() })
      .eq('user_id', user.id)
      .eq('type', 'PASSWORD_RESET')
      .eq('used', false);

    const { error: tokenError } = await supabase
      .from('verification_tokens')
      .insert({
        user_id: user.id,
        token: tokenHash,
        type: 'PASSWORD_RESET',
        expires_at: expiresAt.toISOString(),
      });

    if (tokenError) {
      return NextResponse.json(
        { success: false, error: 'Failed to create reset token' },
        { status: 500 }
      );
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || '';
    const resetLink = `${appUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;
    const emailSent = await sendPasswordResetEmail(user.email, user.name || 'User', resetLink);

    if (!emailSent) {
      await supabase.from('verification_tokens').delete().eq('user_id', user.id).eq('token', tokenHash);
      console.warn('Password recovery provider did not accept the message.');
    } else {
      await createAuditLog(user.id, 'PASSWORD_RESET_REQUESTED', 'USER', user.id);
    }

    return NextResponse.json(
      {
        success: true,
        message: 'If your account is eligible, check your inbox for recovery instructions.',
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Password reset request error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
