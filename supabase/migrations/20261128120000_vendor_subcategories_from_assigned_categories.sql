alter table public.couponly_vendor_subcategories
  drop constraint couponly_vendor_subcategories_vendor_id_category_id_fkey,
  add constraint couponly_vendor_subcategories_vendor_id_category_id_fkey
    foreign key (vendor_id, category_id)
    references public.couponly_vendor_categories(vendor_id, category_id)
    on delete cascade deferrable initially deferred;

create or replace function public.kouponly_apply_vendor_taxonomy()
returns trigger language plpgsql set search_path = '' as $$
declare
  category_name text;
  requested_name text;
  category_ids text[];
  category_count integer;
begin
  requested_name := coalesce(new.payload->>'mainCategory', new.payload->>'category');
  if new.category_id is null then
    select id into new.category_id from public.couponly_categories
    where active and lower(name) = lower(requested_name) limit 1;
  end if;

  if jsonb_typeof(new.payload->'categoryIds') = 'array' then
    select coalesce(array_agg(id order by ordinality), '{}') into category_ids
    from jsonb_array_elements_text(new.payload->'categoryIds') with ordinality as requested(id, ordinality);
  elsif tg_op = 'UPDATE' and new.category_id is not distinct from old.category_id then
    select coalesce(array_agg(id order by ordinality), array[new.category_id]) into category_ids
    from jsonb_array_elements_text(coalesce(old.payload->'categoryIds', jsonb_build_array(old.category_id))) with ordinality as existing(id, ordinality);
  else
    category_ids := array[new.category_id];
  end if;

  if coalesce(cardinality(category_ids), 0) = 0 or category_ids[1] is distinct from new.category_id then
    raise exception 'The first selected category must be the primary category' using errcode = '22023';
  end if;
  select count(*) into category_count from (select distinct unnest(category_ids)) selected;
  if category_count <> cardinality(category_ids) then
    raise exception 'A category can only be selected once' using errcode = '22023';
  end if;
  if (select count(*) from public.couponly_categories c where c.id = any(category_ids) and c.active) <> cardinality(category_ids) then
    raise exception 'Every selected category must be active' using errcode = '22023';
  end if;

  select name into category_name from public.couponly_categories where id = new.category_id and active;
  if category_name is null then
    raise exception 'Select an active primary category' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(new.payload->'subcategory', '[]'::jsonb)) <> 'array' then
    raise exception 'Vendor subcategories must be an array' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements_text(coalesce(new.payload->'subcategory', '[]'::jsonb)) label
    where not exists (
      select 1 from public.couponly_subcategories s
      where s.category_id = any(category_ids) and s.name = label
    )
  ) then
    raise exception 'Every subcategory must belong to an assigned category' using errcode = '22023';
  end if;

  new.payload := new.payload || jsonb_build_object('mainCategory', category_name, 'categoryIds', to_jsonb(category_ids));
  return new;
end $$;

create or replace function public.kouponly_sync_vendor_subcategories()
returns trigger language plpgsql security definer set search_path = '' as $$
declare category_ids text[];
begin
  select coalesce(array_agg(id order by ordinality), array[new.category_id]) into category_ids
  from jsonb_array_elements_text(coalesce(new.payload->'categoryIds', jsonb_build_array(new.category_id))) with ordinality as selected(id, ordinality);

  delete from public.kouponly_vendor_subcategories where vendor_id = new.id;
  insert into public.kouponly_vendor_subcategories(vendor_id, subcategory_id, category_id)
  select distinct new.id, s.id, s.category_id
  from public.kouponly_subcategories s
  join jsonb_array_elements_text(coalesce(new.payload->'subcategory', '[]'::jsonb)) label on label = s.name
  where s.category_id = any(category_ids);
  return new;
end $$;

notify pgrst, 'reload schema';
