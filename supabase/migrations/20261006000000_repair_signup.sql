-- Repair legacy projects before installing the workspace provisioning trigger.
create or replace function public.handle_auth_user_created() returns trigger language plpgsql security definer set search_path='' as $$
declare
  r public.user_role := case when upper(new.raw_user_meta_data->>'role') in ('CA','FIRM_ADMIN') then 'CA'::public.user_role else 'CLIENT'::public.user_role end;
  n text := coalesce(nullif(btrim(new.raw_user_meta_data->>'name'),''),nullif(btrim(new.raw_user_meta_data->>'full_name'),''),nullif(split_part(new.email,'@',1),''),'TaxMate user');
  verified boolean := new.email_confirmed_at is not null;
begin
  insert into public.profiles(id,email,full_name,role,is_verified,metadata) values(new.id,new.email,n,r,verified,coalesce(new.raw_user_meta_data,'{}'::jsonb) - 'role' - 'organization_id');
  insert into public.users(id,email,name,role,email_verified,status) values(new.id,new.email,n,r,verified,case when verified then 'ACTIVE'::public.user_status else 'PENDING_VERIFICATION'::public.user_status end);
  return new;
end; $$;

create or replace function public.taxmate_sync_confirmation() returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.profiles set is_verified = new.email_confirmed_at is not null where id = new.id and email = new.email;
  update public.users set email_verified = new.email_confirmed_at is not null,
    status = case when status = 'PENDING_VERIFICATION' and new.email_confirmed_at is not null then 'ACTIVE'::public.user_status else status end
    where id = new.id and email = new.email;
  return new;
end; $$;
create or replace trigger taxmate_confirm_email after update of email_confirmed_at on auth.users
for each row when (old.email_confirmed_at is distinct from new.email_confirmed_at)
execute function public.taxmate_sync_confirmation();
