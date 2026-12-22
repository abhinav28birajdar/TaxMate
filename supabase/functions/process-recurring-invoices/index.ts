export {};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error('Supabase service configuration is missing');
    }

    const headers = {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
    };
    const response = await fetch(`${supabaseUrl}/rest/v1/invoices?select=*`, { headers });
    if (!response.ok) throw new Error(await response.text());

    const invoices = await response.json();
    const today = new Date();
    const templates = invoices.filter((invoice: any) => {
      const metadata = invoice.metadata || {};
      const nextDate = metadata.nextInvoiceDate ? new Date(metadata.nextInvoiceDate) : null;
      const endDate = metadata.recurringEndDate ? new Date(metadata.recurringEndDate) : null;
      return (metadata.isRecurring === true || metadata.isRecurring === 'true')
        && !metadata.recurringParentId
        && nextDate
        && nextDate <= today
        && (!endDate || endDate >= today);
    });

    let invoicesGenerated = 0;
    for (const template of templates) {
      const metadata = template.metadata || {};
      const nextDate = new Date(today);
      switch (metadata.recurringFrequency) {
        case 'weekly': nextDate.setDate(nextDate.getDate() + 7); break;
        case 'quarterly': nextDate.setMonth(nextDate.getMonth() + 3); break;
        case 'yearly': nextDate.setFullYear(nextDate.getFullYear() + 1); break;
        default: nextDate.setMonth(nextDate.getMonth() + 1);
      }

      const insertResponse = await fetch(`${supabaseUrl}/rest/v1/invoices`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify({
          ca_id: template.ca_id,
          client_id: template.client_id,
          invoice_number: `INV-${Date.now()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
          description: template.description,
          subtotal: template.subtotal || template.amount,
          tax_amount: template.tax_amount || 0,
          discount_amount: template.discount_amount || 0,
          total_amount: template.total_amount || template.amount,
          currency: template.currency || 'INR',
          status: 'DRAFT',
          issue_date: today.toISOString().slice(0, 10),
          due_date: template.due_date || null,
          line_items: template.line_items || [],
          metadata: { isRecurring: false, recurringParentId: template.id },
        }),
      });
      if (!insertResponse.ok) {
        console.error('Failed to generate recurring invoice', await insertResponse.text());
        continue;
      }

      const updateResponse = await fetch(`${supabaseUrl}/rest/v1/invoices?id=eq.${template.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          metadata: { ...metadata, nextInvoiceDate: nextDate.toISOString() },
        }),
      });
      if (!updateResponse.ok) {
        console.error('Failed to advance recurring invoice', await updateResponse.text());
        continue;
      }
      invoicesGenerated++;
    }

    return new Response(JSON.stringify({
      success: true,
      invoicesGenerated,
      timestamp: today.toISOString(),
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
