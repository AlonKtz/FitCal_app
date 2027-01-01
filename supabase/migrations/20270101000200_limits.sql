begin;
create table fitcal_private.budgets(
 member uuid references auth.users(id) on delete cascade,
 kind text, started timestamptz not null, used int not null,
 primary key(member,kind)
);
create table fitcal_private.incidents(
 day date, category text, hits bigint not null, primary key(day,category)
);
alter table fitcal_private.budgets enable row level security;
alter table fitcal_private.incidents enable row level security;
revoke all on fitcal_private.budgets,fitcal_private.incidents from public,anon,authenticated;

create function fitcal_private.consume(k text, cap int) returns boolean
language plpgsql security definer set search_path='' as $$
declare t timestamptz:=clock_timestamp();
begin
 insert into fitcal_private.budgets as b values(auth.uid(),k,t,1)
 on conflict(member,kind) do update set
 started=case when b.started<=t-interval '1 minute' then t else b.started end,
 used=case when b.started<=t-interval '1 minute' then 1 else b.used+1 end
 where b.used<cap or b.started<=t-interval '1 minute';
 return found;
end $$;
revoke all on function fitcal_private.consume(text,int) from public,anon,authenticated;

create function fitcal_private.write_limit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if pg_trigger_depth()=1 and auth.uid() is not null then
  if public.fitcal_member() is null then raise insufficient_privilege; end if;
  if not fitcal_private.consume('write',30) then
   raise exception 'limit' using errcode='PT429';
  end if;
 end if;
 return null;
end $$;
revoke all on function fitcal_private.write_limit() from public,anon,authenticated;
create trigger limit_days before insert or update on public.fitcal_days
 for each statement execute function fitcal_private.write_limit();
create trigger limit_preferences before insert or update on public.fitcal_food_preferences
 for each statement execute function fitcal_private.write_limit();

create function public.fitcal_report(category text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if public.fitcal_member() is null or category is null or category not in ('load','save','conflict','quota','ai','catalog','runtime','backup') then return; end if;
 if not fitcal_private.consume('report',6) then return; end if;
 delete from fitcal_private.incidents where day<current_date-29;
 insert into fitcal_private.incidents as i values(current_date,$1,1)
 on conflict on constraint incidents_pkey do update set hits=i.hits+1;
end $$;
create function public.fitcal_health() returns table(day date,category text,hits bigint)
language sql stable security definer set search_path='' as $$
 select i.* from fitcal_private.incidents i
 where i.day>=current_date-29 and exists(select 1 from public.fitcal_owner where user_id=auth.uid())
 order by i.day desc,i.hits desc
$$;
revoke all on function public.fitcal_report(text),public.fitcal_health() from public,anon;
grant execute on function public.fitcal_report(text),public.fitcal_health() to authenticated;
commit;
