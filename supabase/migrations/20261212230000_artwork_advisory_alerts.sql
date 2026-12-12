-- One durable admin-only summary per logo upload, not per product generation.
create or replace function private.notify_artwork_failure() returns trigger
language plpgsql security definer set search_path='' as $$
declare store_name text; event text; service_message text;
begin
  if new.status <> 'failed' and coalesce(new.state->'printQuality'->>'status','ready') = 'ready' then return new; end if;
  select name into store_name from public.stores where id=new.store_id;
  event := 'artwork-upload:'||new.store_id||':'||md5(coalesce(new.logo_path,coalesce(new.generation_id,new.id)::text));
  service_message := new.state->'printQuality'->'visualComparison'->'serviceIssue'->>'message';
  perform private.notify_admins(
    'Artwork review summary: '||coalesce(store_name,'Store'),
    coalesce(service_message||' ','')||
    'One or more products have artwork screening findings or a generation issue. This single alert covers this logo upload; all product findings and any later updates are available in the admin Products tab. Renderable artwork continues through product generation and publication. Screening findings are not supplier rejections. Review the actual previews and resolve genuine issues using the product controls. Artwork issues and review alerts are admin-only; no action is requested from the store owner.',
    '/dashboard/admin/stores/'||new.store_id||'?tab=products', event, new.store_id
  );
  return new;
end; $$;
revoke all on function private.notify_artwork_failure() from public,anon,authenticated;
drop trigger if exists artwork_failure_admin_notify on public.product_generation_jobs;
create trigger artwork_failure_admin_notify after insert or update of status,state on public.product_generation_jobs
for each row execute function private.notify_artwork_failure();

-- Internal artwork review is not an owner lifecycle event. Keep normal lineup-ready emails.
create or replace function private.notify_reviewed_product_enabled() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  return new;
end; $$;
revoke all on function private.notify_reviewed_product_enabled() from public,anon,authenticated;
