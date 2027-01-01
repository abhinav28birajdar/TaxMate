import { canAccessClientRecord, type ServerAuthContext } from './server-auth';

type DocumentOwner = {
  user_id?: string | null;
  uploaded_by?: string | null;
  ca_id?: string | null;
  client_id?: string | null;
  is_shared_with_ca?: boolean | null;
};

export async function canAccessDocument(auth: ServerAuthContext, doc: DocumentOwner) {
  if (auth.isAdmin || doc.user_id === auth.userId || doc.uploaded_by === auth.userId) return true;
  if (auth.isCAOrStaff) return doc.ca_id === auth.userId && doc.is_shared_with_ca !== false;
  return auth.role === 'CLIENT' && !!doc.client_id && canAccessClientRecord(auth, doc.client_id);
}
