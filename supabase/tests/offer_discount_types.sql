begin;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values('eeeeeeee-1128-0000-0000-000000000001','discount-types-fixture@rajagiri.edu.in',now(),'{}');

do $$
declare
  uid constant uuid := 'eeeeeeee-1128-0000-0000-000000000001';
  vendor constant text := 'qa-discount-types';
  category text;
  offer_id text;
  round_id uuid;
  receipt jsonb;
  mutation uuid;
  item record;
begin
  select id into category from public.couponly_categories where active order by sort_order limit 1;
  insert into public.couponly_vendors(id,name,status,vendor_type,category_id,locations)
  values(vendor,'Discount QA','Active','in_store',category,
    '[{"id":"a","name":"Branch A"},{"id":"b","name":"Branch B"}]');
  perform set_config('request.jwt.claim.sub',uid::text,true);
  round_id := (public.kouponly_account_benefits()->'subscription'->>'roundId')::uuid;
  assert round_id is not null, 'Fixture must have a coupon round';

  for item in select * from (values
    ('percentage',25::numeric,400::numeric,null::numeric,100::numeric,300::numeric),
    ('amount',100,80,null,80,0),
    ('buy1get1',null,250,100,100,150),
    ('free',null,120,null,120,0),
    ('combo',299,450,null,151,299),
    ('fixed_price',299,450,null,151,299)
  ) as t(kind,value,subtotal,free_item,saved,payable) loop
    offer_id := vendor || '-' || item.kind;
    update public.couponly_vendors set payload = jsonb_set(payload, '{offers}', coalesce(payload->'offers','[]') ||
      jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('id',offer_id,'titleEn',item.kind,'discountType',item.kind,
        'discountValue',item.value,'redemptionMode','inStore','currency','INR','branchIds',jsonb_build_array('a')))))
      where id=vendor;
    assert exists(select 1 from public.couponly_offers o where o.id=offer_id and o.discount_type=item.kind
      and o.discount_value is not distinct from item.value), 'Admin values must project for ' || item.kind;

    mutation := gen_random_uuid();
    begin
      perform public.kouponly_redeem_coupon(offer_id,round_id,mutation,item.subtotal,item.free_item,'b');
      raise exception 'Incorrect branch accepted';
    exception when raise_exception then assert sqlerrm='OFFER_UNAVAILABLE_AT_BRANCH'; end;
    if item.kind='buy1get1' then
      begin
        perform public.kouponly_redeem_coupon(offer_id,round_id,mutation,100,60,'a');
        raise exception 'Invalid BOGO accepted';
      exception when raise_exception then assert sqlerrm='Enter the cheaper item price for Buy 1 Get 1'; end;
    elsif item.kind in ('combo','fixed_price') then
      begin
        perform public.kouponly_redeem_coupon(offer_id,round_id,mutation,298,null,'a');
        raise exception 'Invalid regular price accepted';
      exception when raise_exception then assert sqlerrm='Bill must cover the exclusive price'; end;
    end if;

    receipt := public.kouponly_redeem_coupon(offer_id,round_id,mutation,item.subtotal,item.free_item,'a');
    assert (receipt->>'estimatedSavings')::numeric=item.saved, 'Correct savings for ' || item.kind;
    assert (receipt->>'payableAmount')::numeric=item.payable, 'Correct payable for ' || item.kind;
    assert receipt->>'branchId'='a' and receipt->>'currency'='INR' and length(receipt->>'code')=5, 'Correct receipt context';
    assert public.kouponly_redeem_coupon(offer_id,round_id,mutation,item.subtotal,item.free_item,'a')=receipt,
      'Retry must return the original receipt';
  end loop;
end $$;

rollback;
