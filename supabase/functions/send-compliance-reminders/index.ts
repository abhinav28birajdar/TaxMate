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
    const today = new Date();
    const end = new Date(today);
    end.setDate(end.getDate() + 7);
    const dueStart = today.toISOString().slice(0, 10);
    const dueEnd = end.toISOString().slice(0, 10);

    const query = `${supabaseUrl}/rest/v1/compliance_deadlines?select=id,title,deadline_type,client_id,ca_id,due_date&due_date=gte.${dueStart}&due_date=lte.${dueEnd}&status=neq.completed&status=neq.cancelled&status=neq.COMPLETED&status=neq.CANCELLED`;
    const response = await fetch(query, { headers });
    if (!response.ok) throw new Error(await response.text());

    const deadlines = await response.json();
    let remindersSent = 0;
    for (const deadline of deadlines) {
      const notifications = [];
      if (deadline.ca_id) notifications.push({ user_id: deadline.ca_id, type: 'FILING_DEADLINE', title: `${deadline.title || 'Compliance'} deadline approaching`, message: `Due: ${deadline.due_date}`, related_entity_type: 'filing', related_entity_id: deadline.id });
      if (deadline.client_id) notifications.push({ user_id: deadline.client_id, type: 'FILING_DEADLINE', title: 'Compliance deadline approaching', message: `${deadline.title || 'A compliance item'} is due on ${deadline.due_date}`, related_entity_type: 'filing', related_entity_id: deadline.id });
      if (notifications.length === 0) continue;

      const insertResponse = await fetch(`${supabaseUrl}/rest/v1/notifications`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify(notifications),
      });
      if (!insertResponse.ok) {
        console.error('Failed to insert compliance reminders', await insertResponse.text());
        continue;
      }
      remindersSent += notifications.length;
    }

    return new Response(JSON.stringify({
      success: true,
      message: 'Compliance reminders cron job processed successfully',
      remindersSent,
      timestamp: today.toISOString(),
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
