import { uploadFile } from '@/lib/storage';

const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

afterEach(() => {
  if (originalSupabaseUrl === undefined) {
    process.env.NEXT_PUBLIC_SUPABASE_URL = '';
  } else {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
  }

  if (originalServiceRoleKey === undefined) {
    process.env.SUPABASE_SERVICE_ROLE_KEY = '';
  } else {
    process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceRoleKey;
  }
});

describe('server storage configuration', () => {
  it('fails explicitly when project credentials are missing', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = '';
    process.env.SUPABASE_SERVICE_ROLE_KEY = '';

    await expect(uploadFile('documents', 'test/file.pdf', Buffer.from('test'))).rejects.toThrow(
      'Server storage requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'
    );
  });
});
