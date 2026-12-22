import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { ensureUserProvisioned } from '@/lib/backend/provision-user';

export const dynamic = 'force-dynamic';

export async function POST(_request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const result = await ensureUserProvisioned(user);
    return NextResponse.json({
      success: true,
      role: result.role,
      profile: result.profile,
    });
  } catch (err: any) {
    console.error('Auth profile sync error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to sync user profile' },
      { status: 500 }
    );
  }
}

