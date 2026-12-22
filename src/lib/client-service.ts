import { getServiceClient } from '@/lib/backend/supabase';

export const clientService = {
  // Create client
  async createClient(caId: string, data: {
    fullName: string;
    displayName?: string;
    email: string;
    phone?: string;
    alternatePhone?: string;
    clientType: 'individual' | 'company' | 'huf' | 'trust' | 'partnership' | 'llp';
    pan?: string;
    aadhaar?: string;
    gstin?: string;
    tan?: string;
    cin?: string;
    dateOfBirth?: string;
    dateOfIncorporation?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    country?: string;
    status?: 'active' | 'inactive' | 'prospect' | 'archived';
    source?: 'referral' | 'walk_in' | 'online' | 'other';
    riskLevel?: 'low' | 'medium' | 'high';
    notes?: string;
    tags?: string[];
    portalAccess?: boolean;
  }) {
    const adminClient = getServiceClient();
    const supabase = getServiceClient();

    if (!data.fullName?.trim() || !data.email?.trim()) throw new Error('Name and email are required.');
    const { data: owner, error: ownerError } = await supabase.from('users').select('id').eq('id', caId).maybeSingle();
    if (ownerError || !owner) throw new Error('Your practice profile needs to be linked before adding clients.');
    let portalUserId: string | null = null;
    if (data.portalAccess) {
      const { data: invitation, error } = await adminClient.auth.admin.inviteUserByEmail(data.email.trim(), {
        data: { name: data.fullName, role: 'CLIENT' },
        redirectTo: 'https://taxmateone.vercel.app/portal/login',
      });
      if (error || !invitation.user) {
        throw new Error(error?.status === 429 ? 'Email limit reached. Retry later or add the client without an invitation.' : error?.message || 'Invitation failed.');
      }
      portalUserId = invitation.user.id;
    }

    const { data: client, error: clientError } = await supabase
      .from('clients')
      .insert({
        organization_id: null,
        assigned_ca_id: caId,
        client_type: data.clientType,
        full_name: data.fullName,
        display_name: data.displayName || data.fullName,
        email: data.email,
        phone: data.phone,
        alternate_phone: data.alternatePhone,
        pan: data.pan,
        aadhaar: data.aadhaar,
        gstin: data.gstin,
        tan: data.tan,
        cin: data.cin,
        date_of_birth: data.dateOfBirth ? data.dateOfBirth : null,
        date_of_incorporation: data.dateOfIncorporation ? data.dateOfIncorporation : null,
        address: data.address,
        city: data.city,
        state: data.state,
        pincode: data.pincode,
        country: data.country || 'India',
        status: data.status || 'active',
        source: data.source || 'other',
        risk_level: data.riskLevel || 'low',
        notes: data.notes,
        tags: data.tags || [],
        portal_access: !!portalUserId,
        portal_user_id: portalUserId
      })
      .select()
      .single();

    if (clientError) throw clientError;
    return client;
  },

  // Get all clients for CA
  async getClientsByCA(caId: string, filters?: {
    search?: string;
    type?: string;
    status?: string;
    skip?: number;
    take?: number;
  }) {
    const supabase = getServiceClient();

    let query = supabase
      .from('clients')
      .select('*', { count: 'exact' })
      .eq('assigned_ca_id', caId);

    if (filters?.type && filters.type !== 'all') {
      query = query.eq('client_type', filters.type);
    }
    if (filters?.status && filters.status !== 'all') {
      query = query.eq('status', filters.status);
    }

    if (filters?.search) {
      query = query.or(
        `full_name.ilike.%${filters.search}%,email.ilike.%${filters.search}%,pan.ilike.%${filters.search}%,gstin.ilike.%${filters.search}%`
      );
    }

    const skip = filters?.skip || 0;
    const take = filters?.take || 20;

    query = query
      .order('created_at', { ascending: false })
      .range(skip, skip + take - 1);

    const { data, error, count } = await query;
    if (error) throw error;

    return { clients: data || [], total: count || 0 };
  },

  // Get client by ID
  async getClientById(clientId: string) {
    const supabase = getServiceClient();

    const { data: client, error } = await supabase
      .from('clients')
      .select('*')
      .eq('id', clientId)
      .single();

    if (error) throw error;

    // Fetch related records in parallel using client ID
    const [documents, tasks, invoices, appointments, compliance, notes] = await Promise.all([
      supabase.from('documents').select('*').eq('client_id', clientId),
      supabase.from('tasks').select('*').eq('client_id', clientId),
      supabase.from('invoices').select('*').eq('client_id', clientId),
      supabase.from('appointments').select('*').eq('client_id', clientId),
      supabase.from('compliance_records').select('*').eq('client_id', clientId),
      supabase.from('client_notes').select('*').eq('client_id', clientId),
    ]);

    return {
      ...client,
      documents: documents.data || [],
      tasks: tasks.data || [],
      invoices: invoices.data || [],
      appointments: appointments.data || [],
      complianceRecords: compliance.data || [],
      notes: notes.data || [],
    };
  },

  // Update client
  async updateClient(clientId: string, data: Partial<any>) {
    const supabase = getServiceClient();

    const { data: updatedClient, error } = await supabase
      .from('clients')
      .update({
        full_name: data.fullName || data.full_name,
        display_name: data.displayName || data.display_name,
        email: data.email,
        phone: data.phone,
        alternate_phone: data.alternatePhone || data.alternate_phone,
        pan: data.pan,
        aadhaar: data.aadhaar,
        gstin: data.gstin,
        tan: data.tan,
        cin: data.cin,
        date_of_birth: data.dateOfBirth || data.date_of_birth,
        date_of_incorporation: data.dateOfIncorporation || data.date_of_incorporation,
        address: data.address,
        city: data.city,
        state: data.state,
        pincode: data.pincode,
        country: data.country,
        status: data.status,
        source: data.source,
        risk_level: data.riskLevel || data.risk_level,
        notes: data.notes,
        tags: data.tags,
        updated_at: new Date().toISOString()
      })
      .eq('id', clientId)
      .select()
      .single();

    if (error) throw error;
    return updatedClient;
  },

  // Delete client
  async deleteClient(clientId: string) {
    const supabase = getServiceClient();
    // A client record does not own the linked Supabase account.
    const { error } = await supabase.from('clients').delete().eq('id', clientId);
    if (error) throw error;

    return { success: true };
  },

  // Get client timeline/activity
  async getClientTimeline(clientId: string, limit: number = 50) {
    const supabase = getServiceClient();

    const [tasks, documents, invoices, appointments, notes] = await Promise.all([
      supabase.from('tasks').select('*').eq('client_id', clientId).order('updated_at', { ascending: false }).limit(limit),
      supabase.from('documents').select('*').eq('client_id', clientId).order('created_at', { ascending: false }).limit(limit),
      supabase.from('invoices').select('*').eq('client_id', clientId).order('created_at', { ascending: false }).limit(limit),
      supabase.from('appointments').select('*').eq('client_id', clientId).order('start_time', { ascending: false }).limit(limit),
      supabase.from('client_notes').select('*').eq('client_id', clientId).order('created_at', { ascending: false }).limit(limit),
    ]);

    return {
      tasks: tasks.data || [],
      documents: documents.data || [],
      invoices: invoices.data || [],
      appointments: appointments.data || [],
      notes: notes.data || [],
    };
  },

  // Add tag to client
  async addTagToClient(clientId: string, tagName: string) {
    const supabase = getServiceClient();
    const { data: client } = await supabase.from('clients').select('tags').eq('id', clientId).single();
    if (!client) throw new Error('Client not found');

    const tags = Array.isArray(client.tags) ? client.tags : [];
    if (!tags.includes(tagName)) {
      tags.push(tagName);
      await supabase.from('clients').update({ tags }).eq('id', clientId);
    }
  },

  // Get clients by tag
  async getClientsByTag(caId: string, tagName: string) {
    const supabase = getServiceClient();
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .eq('assigned_ca_id', caId)
      .contains('tags', [tagName]);

    if (error) throw error;
    return data || [];
  },
};
