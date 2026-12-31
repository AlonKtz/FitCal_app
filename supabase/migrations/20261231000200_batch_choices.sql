create or replace function fitcal_private.remember_food() returns trigger language plpgsql security invoker set search_path = '' as $$
declare pref jsonb;
begin
  for pref in select value from jsonb_array_elements(coalesce(new.data->'foodChoices','[]') || jsonb_build_array(new.data->'foodChoice')) where value <> 'null'::jsonb loop
    insert into public.fitcal_food_preferences(user_id,lookup,product)
    values (new.user_id,pref->>'lookup',pref->>'product')
    on conflict(user_id,lookup) do update set product=excluded.product;
  end loop;
  new.data := new.data - 'foodChoice' - 'foodChoices';
  return new;
end $$;
