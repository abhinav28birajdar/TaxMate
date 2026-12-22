-- Add missing workspace fields on legacy installations without replacing existing data.
alter table public.conversations
  add column if not exists is_archived boolean default false,
  add column if not exists type text default 'direct',
  add column if not exists title text,
  add column if not exists participant_ids uuid[] default '{}';
alter table public.messages
  add column if not exists attachments jsonb default '[]',
  add column if not exists reactions jsonb default '{}',
  add column if not exists reply_to_id uuid,
  add column if not exists is_edited boolean default false;
alter table public.support_tickets
  add column if not exists ticket_number text,
  add column if not exists category text,
  add column if not exists admin_response text,
  add column if not exists resolution text,
  add column if not exists resolved_at timestamptz,
  add column if not exists responded_at timestamptz,
  add column if not exists responded_by uuid;

-- Private workspace dates are separate from the public calendar of statutory deadlines.
create table if not exists public.workspace_deadlines(
  id uuid primary key default gen_random_uuid(), title text not null, description text,
  deadline_type text, compliance_type text, due_date date not null, client_id uuid not null,
  ca_id uuid, case_id uuid, status text, is_automated boolean, reminder_days int[],
  created_at timestamptz default now(), updated_at timestamptz default now()
);
alter table public.workspace_deadlines enable row level security;
alter table public.support_tickets enable row level security;
revoke all on public.workspace_deadlines from anon,authenticated;
grant select,insert,update,delete on public.workspace_deadlines to service_role;
create index if not exists workspace_deadline_owner on public.workspace_deadlines(ca_id,due_date);
grant select on public.support_tickets,public.workspace_deadlines to authenticated;
do $$
begin
  if not exists(select from pg_policies where schemaname='public' and tablename='support_tickets' and policyname='ticket_owner_read') then
    create policy ticket_owner_read on public.support_tickets for select to authenticated using (user_id=(select auth.uid()));
  end if;
  if not exists(select from pg_policies where schemaname='public' and tablename='workspace_deadlines' and policyname='deadline_owner_read') then
    create policy deadline_owner_read on public.workspace_deadlines for select to authenticated using (ca_id=(select auth.uid()) or client_id=(select auth.uid()));
  end if;
  if exists(select from pg_publication where pubname='supabase_realtime') then
    if not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='support_tickets') then
      alter publication supabase_realtime add table public.support_tickets;
    end if;
    if not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='workspace_deadlines') then
      alter publication supabase_realtime add table public.workspace_deadlines;
    end if;
  end if;
end;
$$;
notify pgrst,'reload schema';
