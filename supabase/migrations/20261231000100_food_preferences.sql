begin;
create table public.fitcal_food_preferences (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lookup text not null check (length(lookup) between 1 and 256),
  product text not null check (length(product) between 1 and 256),
  primary key(user_id, lookup)
);
alter table public.fitcal_food_preferences enable row level security;
revoke all on public.fitcal_food_preferences from public, anon, authenticated;
grant select, insert, update on public.fitcal_food_preferences to authenticated;
create policy own_preferences on public.fitcal_food_preferences for all to authenticated
  using (user_id = (select auth.uid()) and user_id in (select user_id from public.fitcal_owner))
  with check (user_id = (select auth.uid()) and user_id in (select user_id from public.fitcal_owner));
create function fitcal_private.remember_food() returns trigger language plpgsql security invoker set search_path = '' as $$
declare pref jsonb := new.data->'foodChoice';
begin
  if pref is not null then
    insert into public.fitcal_food_preferences(user_id,lookup,product)
    values (new.user_id,pref->>'lookup',pref->>'product')
    on conflict(user_id,lookup) do update set product=excluded.product;
    new.data := new.data - 'foodChoice';
  end if;
  return new;
end $$;
create trigger remember_food before insert or update of data on public.fitcal_days
  for each row execute function fitcal_private.remember_food();
commit;
