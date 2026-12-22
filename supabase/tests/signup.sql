begin;
set local search_path = auth;
do $$
declare
  uid uuid := gen_random_uuid();
begin
  insert into auth.users(id,email,raw_user_meta_data)
    values(uid, uid::text || '@example.invalid', '{"role":"CLIENT","name":"Signup test"}');
  if not exists (select 1 from public.users where id=uid and role='CLIENT' and status='PENDING_VERIFICATION') then
    raise exception 'Missing pending client';
  end if;
  update auth.users set email_confirmed_at=now() where id=uid;
  if not exists (select 1 from public.users u join public.profiles p using(id)
    where u.id=uid and u.status='ACTIVE' and u.email_verified and p.is_verified) then
    raise exception 'Confirmation failed';
  end if;
  update public.users set status='SUSPENDED' where id=uid;
  update auth.users set email_confirmed_at=now()+interval '1 second' where id=uid;
  if not exists (select 1 from public.users where id=uid and status='SUSPENDED') then
    raise exception 'Confirmation changed suspension';
  end if;
end;
$$;
rollback;
