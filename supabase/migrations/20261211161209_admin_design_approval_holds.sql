-- Design holds are classified by Printful's dedicated approval event, not guessed from a generic hold.
alter table public.order_tracking drop constraint order_tracking_status_check;
alter table public.order_tracking add constraint order_tracking_status_check check(status in ('received','preparing','in_production','on_hold','awaiting_design_approval','partially_shipped','shipped','delivered','needs_attention','canceled','refunded'));
alter table public.order_status_emails drop constraint order_status_emails_kind_check;
alter table public.order_status_emails add constraint order_status_emails_kind_check check(kind in ('fulfilling','recovered','received','preparing','in_production','on_hold','awaiting_design_approval','partially_shipped','shipped','delivered','needs_attention','canceled','refunded'));

create or replace function private.enqueue_order_status_emails(p_order uuid,p_kind text)
returns void language plpgsql security definer set search_path='' as $$
declare o public.orders; t public.order_tracking; s public.stores; r record; title text; msg text; event text; package jsonb; package_number integer:=0; internal_issue boolean;
begin
 select * into o from public.orders where id=p_order;
 select * into t from public.order_tracking where order_id=p_order;
 if t.order_id is null then raise exception 'Order tracking unavailable'; end if;
 if p_kind<>t.status then raise exception 'Status does not match tracking'; end if;
 select * into s from public.stores where id=o.store_id;
 internal_issue:=t.status in ('awaiting_design_approval','on_hold','needs_attention');
 event:='status:'||t.revision||':'||t.status;
 title:=case t.status when 'received' then 'Order received' when 'preparing' then 'Preparing your order'
 when 'in_production' then 'Your order is being made' when 'awaiting_design_approval' then 'Awaiting design approval' when 'on_hold' then 'Order update: temporarily on hold'
 when 'partially_shipped' then 'Part of your order has shipped' when 'shipped' then 'Your order has shipped'
 when 'delivered' then 'Your order has been delivered' when 'needs_attention' then 'Order update: needs attention'
 when 'canceled' then 'Order canceled' when 'refunded' then 'Order refunded' end;
 if not internal_issue and exists(select 1 from public.order_status_history where order_id=o.id and revision=t.revision-1 and status=t.status) then title:='Package tracking updated'; end if;
 msg:=title||' — '||s.name||E'\n\nOrder '||o.id||E'\n\n';
 if t.status in ('needs_attention','on_hold') then msg:=msg||'VeryMerch is reviewing this order. Please do not place it again. Contact help@verymerch.com if you need assistance.'||E'\n\n'; end if;
 if jsonb_array_length(t.shipments)>0 then
  msg:=msg||E'Package tracking (items may ship separately):\n';
  for package in select value from jsonb_array_elements(t.shipments) loop
   package_number:=package_number+1;
   msg:=msg||E'\nPackage '||package_number||' — '||coalesce(package->>'carrier','Carrier')||E'\n';
   msg:=msg||case package->>'status' when 'delivered' then 'Delivered' when 'shipped' then 'Shipped' else 'Tracking available — awaiting shipment' end||E'\n';
   if nullif(package->>'trackingNumber','') is not null then msg:=msg||'Tracking number: '||(package->>'trackingNumber')||E'\n'; end if;
   if nullif(package->>'trackingUrl','') is not null then msg:=msg||'Track package: '||(package->>'trackingUrl')||E'\n';
   else msg:=msg||E'Carrier tracking link is not available yet.\n'; end if;
  end loop;
  msg:=msg||E'\n';
 elsif t.status in ('partially_shipped','shipped','delivered') then
  msg:=msg||E'Tracking details are not available yet. We will email an update when they are available.\n\n';
 end if;
 if internal_issue then
  msg:=msg||'VeryMerch admin action required. Review the fulfillment issue and any design proof. Resolve this with Printful; store owners and buyers are not notified about this issue.'||E'\n\nView admin order: https://www.verymerch.com/dashboard/admin/orders/'||o.id;
 else
 msg:=msg||'View status in VeryMerch: https://www.verymerch.com/track/'||t.token||E'\n\nKeep this private tracking link secure. Questions? Contact help@verymerch.com.';
 end if;
 for r in select lower(btrim(email)) as email from (
  select o.customer_email as email where not internal_issue union all select email from auth.users where id=s.owner_id and not internal_issue
  union all select u.email from auth.users u join public.user_roles ur on ur.user_id=u.id where ur.role='admin'
 ) recipients where nullif(btrim(email),'') is not null group by lower(btrim(email)) loop
  insert into public.order_status_emails(order_id,event_key,kind,recipient_email,email_payload)
  values(o.id,event,t.status,r.email,jsonb_build_object('to',jsonb_build_array(r.email),'subject',title||' — '||s.name,'text',msg))
  on conflict(order_id,event_key,recipient_email) do nothing;
 end loop;
 for r in select distinct u.id from auth.users u where (not internal_issue and (u.id=s.owner_id or
   (u.email_confirmed_at is not null and lower(btrim(u.email))=lower(btrim(o.customer_email))))) or
   exists(select 1 from public.user_roles ur where ur.user_id=u.id and ur.role='admin') loop
  insert into public.notifications(recipient_id,store_id,title,message,href,event_key)
  values(r.id,o.store_id,title,'Order '||o.id||' · '||s.name,case when internal_issue then '/dashboard/admin/orders/'||o.id else '/track/'||t.token end,'order-status:'||o.id||':'||t.revision)
  on conflict(recipient_id,event_key) where event_key is not null do nothing;
 end loop;
end $$;


-- Stop queued operational alerts from reaching non-admin recipients. Already sent email cannot be recalled.
update public.order_status_emails e set email_status='skipped',last_error='Fulfillment issues are handled by admins'
where e.email_status='pending' and e.kind in ('on_hold','needs_attention','awaiting_design_approval')
and not exists(select 1 from auth.users u join public.user_roles r on r.user_id=u.id where r.role='admin' and lower(btrim(u.email))=lower(btrim(e.recipient_email)));
