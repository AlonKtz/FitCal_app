begin;
alter table fitcal_private.ai_calls add constraint ai_account_fk
 foreign key(user_id) references auth.users(id) on delete set null not valid;

create function public.delete_fitcal_account(expected_user uuid, confirmation text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
 uid uuid := auth.uid();
 sid uuid := (auth.jwt()->>'session_id')::uuid;
begin
 if uid is null or uid is distinct from expected_user or confirmation is distinct from 'DELETE'
    or uid is distinct from public.fitcal_member() then
   raise insufficient_privilege;
 end if;
 perform 1 from auth.users u where u.id=uid for update;
 if not found or not exists (
   select 1 from auth.sessions s where s.id=sid and s.user_id=uid
    and s.created_at >= now()-interval '10 minutes'
    and (s.not_after is null or s.not_after>now())
 ) then
   raise exception 'recent_login_required' using errcode='P0001';
 end if;
 delete from public.fitcal_days where user_id=uid;
 delete from public.fitcal_food_preferences where user_id=uid;
 delete from fitcal_private.allowed_google a
 where exists(select 1 from public.fitcal_owner o where o.user_id=uid)
 and a.email in (select lower(i.identity_data->>'email') from auth.identities i
                 where i.user_id=uid and i.provider='google');
 delete from public.fitcal_owner where user_id=uid;
 delete from auth.users u where u.id=uid;
 if not found then raise exception 'account_missing'; end if;
 return true;
end $$;
revoke all on function public.delete_fitcal_account(uuid,text) from public,anon;
grant execute on function public.delete_fitcal_account(uuid,text) to authenticated;
commit;
