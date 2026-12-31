begin;
create function public.fitcal_member() returns uuid language sql stable security definer set search_path='' as $$
 select auth.uid() where exists (
   select 1 from auth.identities i where i.user_id=auth.uid() and i.provider='google'
   and i.identity_data->>'email_verified'='true'
   and lower(i.identity_data->>'email') ~ '^[a-z0-9._+%-]+@gmail[.]com$'
 ) or exists(select 1 from public.fitcal_owner where user_id=auth.uid())
$$;
revoke all on function public.fitcal_member() from public,anon;
grant execute on function public.fitcal_member() to authenticated;
alter policy own_days on public.fitcal_days using(user_id=(select public.fitcal_member())) with check(user_id=(select public.fitcal_member()));
alter policy own_preferences on public.fitcal_food_preferences using(user_id=(select public.fitcal_member())) with check(user_id=(select public.fitcal_member()));
alter table fitcal_private.ai_calls add column user_id uuid;
create or replace function public.reserve_fitcal_call(request_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare member_id uuid:=public.fitcal_member();
begin
 if member_id is null then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(732154);
 delete from fitcal_private.ai_calls where created_at < now()-interval '24 hours';
 if (select count(*) from fitcal_private.ai_calls)>=20 or
 (select count(*) from fitcal_private.ai_calls where created_at>now()-interval '1 minute')>=3 or
 (not exists(select 1 from public.fitcal_owner where user_id=member_id) and
 (select count(*) from fitcal_private.ai_calls where user_id=member_id)>=5) then return false; end if;
 insert into fitcal_private.ai_calls(id,user_id) values(request_id,member_id) on conflict do nothing;
 return found;
end $$;
commit;
