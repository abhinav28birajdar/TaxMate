import { canAccessDocument } from '@/lib/api/document-access';
import type { ServerAuthContext } from '@/lib/api/server-auth';

jest.mock('@/lib/api/server-auth', () => ({ canAccessClientRecord: jest.fn(() => Promise.resolve(true)) }));

test('limits vault access to the owner and the practice chosen for sharing', async () => {
  const ca = { userId: 'practice', isCAOrStaff: true, role: 'CA' } as ServerAuthContext;
  const author = { userId: 'client', role: 'CLIENT' } as ServerAuthContext;
  const doc = { ca_id: 'practice', client_id: 'record', uploaded_by: 'client', is_shared_with_ca: false };
  expect(await canAccessDocument(author, doc)).toBe(true);
  expect(await canAccessDocument(ca, doc)).toBe(false);
  expect(await canAccessDocument(ca, { ...doc, is_shared_with_ca: true })).toBe(true);
  expect(await canAccessDocument(ca, { ...doc, ca_id: 'other', is_shared_with_ca: true })).toBe(false);
  expect(await canAccessDocument(ca, { ...doc, uploaded_by: 'practice' })).toBe(true);
});
