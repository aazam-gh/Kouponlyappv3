alter table public.couponly_vendor_subcategories
  add constraint couponly_vendor_subcategories_vendor_id_fkey
  foreign key (vendor_id) references public.couponly_vendors(id) on delete cascade;

notify pgrst, 'reload schema';
