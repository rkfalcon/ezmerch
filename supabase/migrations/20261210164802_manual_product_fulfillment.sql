-- Manual products receive stock snapshots from the same trusted worker as templates.
create or replace function private.apply_product_stock() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.template_id is not null then
    select supplier_stock into new.supplier_stock from public.product_templates where id=new.template_id;
  elsif auth.role() = 'service_role' then
    null;
  elsif tg_op='UPDATE' then new.supplier_stock=old.supplier_stock;
  else new.supplier_stock=null; end if;
  return new;
end; $$;
