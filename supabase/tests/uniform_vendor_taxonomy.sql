-- Runnable against the linked database; all test records are rolled back.
begin;
do $$
declare caught boolean;
begin
  insert into public.couponly_categories(id,name,slug,payload) values
    ('taxonomy-check-food','Taxonomy check food','taxonomy-check-food','{"subcategories":[{"nameEnglish":"Rice","slug":"rice"},{"nameEnglish":"Sweets","slug":"sweets"}]}'),
    ('taxonomy-check-stays','Taxonomy check stays','taxonomy-check-stays','{"subcategories":[{"nameEnglish":"Homestays","slug":"homestays"}]}'),
    ('taxonomy-check-other','Taxonomy check other','taxonomy-check-other','{"subcategories":[{"nameEnglish":"Extra","slug":"extra"}]}');
  insert into public.couponly_vendors(id,name,status,category_id,locations,payload)
  values ('taxonomy-check','Taxonomy check','Active','taxonomy-check-food',
    '[{"id":"one","address":"First branch","latitude":10,"longitude":76},{"id":"two","address":"Second branch"}]',
    '{"mainCategory":"Food","subcategory":["Rice","Sweets","Rice"],"offers":[{"id":"taxonomy-check-offer-one","titleEn":"First offer","active":true},{"id":"taxonomy-check-offer-two","titleEn":"Second offer","active":true}]}');
  assert (select count(*)=2 from public.couponly_vendor_subcategories where vendor_id='taxonomy-check'), 'Multiple subcategories must be distinct';
  assert (select count(*)=2 from public.couponly_offers where vendor_id='taxonomy-check'), 'Offers must remain linked';
  assert (select count(*)=2 from public.couponly_vendor_locations where vendor_id='taxonomy-check'), 'Branches must remain linked';
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  caught:=false;
  begin
    perform public.validate_redemption_atomic('deal-'||(select catalogue_deal_id from public.couponly_vendors where id='taxonomy-check')||'-999','inStore',gen_random_uuid());
  exception when raise_exception or feature_not_supported then caught:=true; end;
  assert caught, 'A fabricated offer index must be rejected before redemption';
  update public.couponly_categories set payload=payload||jsonb_build_object('subcategories',(
    select jsonb_agg(jsonb_build_object('id',s.id,'nameEnglish',case when s.id='taxonomy-check-food:rice' then 'Rice dishes' else s.name end))
    from public.couponly_subcategories s where s.category_id='taxonomy-check-food'
  )) where id='taxonomy-check-food';
  assert exists(select 1 from public.couponly_vendor_subcategories where vendor_id='taxonomy-check' and subcategory_id='taxonomy-check-food:rice'), 'Renaming must preserve assignments';
  assert (select payload->'subcategory' ? 'Rice dishes' from public.couponly_vendors where id='taxonomy-check'), 'Renaming must refresh admin labels';
  update public.couponly_vendors set payload=payload||'{"categoryIds":["taxonomy-check-food","taxonomy-check-stays"],"subcategory":["Rice dishes","Homestays"]}' where id='taxonomy-check';
  assert (select count(*)=2 from public.couponly_vendor_subcategories where vendor_id='taxonomy-check' and category_id in ('taxonomy-check-food','taxonomy-check-stays')), 'Subcategories may come from any assigned category';
  assert exists(
    select 1 from pg_constraint
    where conrelid='public.couponly_vendor_subcategories'::regclass
      and confrelid='public.couponly_vendors'::regclass
      and contype='f' and cardinality(conkey)=1
      and conkey[1]=(select attnum from pg_attribute where attrelid='public.couponly_vendor_subcategories'::regclass and attname='vendor_id')
  ), 'Vendor embedding must keep its direct foreign-key relationship';
  caught:=false;
  begin
    update public.couponly_vendors set payload=payload||'{"categoryIds":["taxonomy-check-food"],"subcategory":["Homestays"]}' where id='taxonomy-check';
  exception when invalid_parameter_value then caught:=true; end;
  assert caught, 'Subcategories from unassigned categories must fail';
  set constraints couponly_vendor_subcategories_vendor_id_category_id_fkey immediate;
  caught:=false;
  begin
    insert into public.couponly_vendor_subcategories values('taxonomy-check','taxonomy-check-other:extra','taxonomy-check-other');
  exception when foreign_key_violation then caught:=true; end;
  assert caught, 'Cross-category direct assignment must fail';
  caught:=false;
  begin
    insert into public.couponly_vendors(id,name,status,payload) values('taxonomy-missing','No category','Active','{}');
  exception when invalid_parameter_value then caught:=true; end;
  assert caught, 'Main category must be required';
  update public.couponly_vendors set category_id='taxonomy-check-stays',
    payload=payload||'{"mainCategory":"Stays","categoryIds":["taxonomy-check-stays"],"subcategory":["Homestays"]}' where id='taxonomy-check';
  set constraints all immediate;
  assert (select count(*)=1 from public.couponly_vendor_subcategories where vendor_id='taxonomy-check' and category_id='taxonomy-check-stays'), 'Changing the main category must replace assignments';
  caught:=false;
  begin
    delete from public.couponly_categories where id='taxonomy-check-stays';
  exception when foreign_key_violation then caught:=true; end;
  assert caught, 'A referenced main category must not be deleted';
end $$;
set local role anon;
do $$
declare caught boolean:=false;
begin
  assert exists(select 1 from public.couponly_subcategories where id='taxonomy-check-food:rice'), 'Taxonomy must be public';
  assert exists(select 1 from public.couponly_vendor_subcategories where vendor_id='taxonomy-check'), 'Active vendor assignments must be public';
  begin
    insert into public.couponly_subcategories(id,category_id,name,slug) values('forbidden','taxonomy-check-food','Forbidden','forbidden');
  exception when insufficient_privilege then caught:=true; end;
  assert caught, 'Public taxonomy writes must fail';
end $$;
reset role;
rollback;
