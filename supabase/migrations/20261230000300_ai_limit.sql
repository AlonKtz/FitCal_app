begin;
create table fitcal_private.ai_calls (
 id uuid primary key, created_at timestamptz not null default now()
);
alter table fitcal_private.ai_calls enable row level security;
revoke all on fitcal_private.ai_calls from public, anon, authenticated;
create function public.reserve_fitcal_call(request_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.fitcal_owner where user_id=auth.uid()) then
   raise insufficient_privilege;
 end if;
 perform pg_advisory_xact_lock(732154);
 delete from fitcal_private.ai_calls where created_at < now()-interval '24 hours';
 if (select count(*) from fitcal_private.ai_calls)>=20 or
 (select count(*) from fitcal_private.ai_calls where created_at>now()-interval '1 minute')>=3 then return false; end if;
 insert into fitcal_private.ai_calls(id) values(request_id) on conflict do nothing;
 return found;
end $$;
revoke all on function public.reserve_fitcal_call(uuid) from public,anon;
grant execute on function public.reserve_fitcal_call(uuid) to authenticated;
commit;
