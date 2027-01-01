begin;
create table public.fitcal_profiles(
 user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 age smallint not null check(age between 19 and 120),
 height numeric not null check(height between 100 and 250),
 sex smallint not null check(sex in (0,1)),
 level smallint not null check(level between 0 and 3)
);
alter table public.fitcal_profiles enable row level security;
revoke all on public.fitcal_profiles from public,anon,authenticated;
grant select,insert,update on public.fitcal_profiles to authenticated;
create policy own_profile on public.fitcal_profiles to authenticated
 using(user_id=(select public.fitcal_member()))
 with check(user_id=(select public.fitcal_member()));
create trigger limit_profiles before insert or update on public.fitcal_profiles
 for each statement execute function fitcal_private.write_limit();
commit;
