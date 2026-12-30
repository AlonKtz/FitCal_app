begin;
create schema fitcal_private;
revoke all on schema fitcal_private from public,anon,authenticated;
create table fitcal_private.allowed_google(email text primary key);
alter table fitcal_private.allowed_google enable row level security;
-- Provision the approved lowercase address separately in the dashboard.
create function fitcal_private.set_owner() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.provider='google' and new.identity_data->>'email_verified'='true'
    and exists(select 1 from fitcal_private.allowed_google where email=lower(new.identity_data->>'email')) then
    insert into public.fitcal_owner(user_id) values(new.user_id) on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function fitcal_private.set_owner() from public,anon,authenticated;
create trigger fitcal_google_owner after insert or update of identity_data on auth.identities
for each row execute function fitcal_private.set_owner();
commit;
