-- Keep internal operational states out of owner/buyer projections.
alter table public.order_tracking add column customer_status text not null default 'preparing';
update public.order_tracking t set customer_status=coalesce((select h.status from public.order_status_history h where h.order_id=t.order_id and h.status not in ('awaiting_design_approval','on_hold','needs_attention') order by h.revision desc limit 1),'preparing');
alter table public.order_tracking add constraint order_tracking_customer_status_check check(customer_status in ('received','preparing','in_production','partially_shipped','shipped','delivered','canceled','refunded'));
create function private.project_customer_order_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status not in ('awaiting_design_approval','on_hold','needs_attention') then new.customer_status:=new.status;
 elsif tg_op='UPDATE' then new.customer_status:=old.customer_status;
 else new.customer_status:='preparing'; end if;
 return new;
end $$;
revoke all on function private.project_customer_order_status() from public,anon,authenticated;
create trigger project_customer_order_status before insert or update of status on public.order_tracking for each row execute function private.project_customer_order_status();

-- Remove historical operational in-app alerts from non-admin accounts; sent email cannot be recalled.
delete from public.notifications n where n.event_key like 'order-status:%'
and exists(select 1 from public.order_status_history h where n.event_key='order-status:'||h.order_id||':'||h.revision and h.status in ('on_hold','needs_attention','awaiting_design_approval'))
and not exists(select 1 from public.user_roles r where r.user_id=n.recipient_id and r.role='admin');

create or replace function private.enqueue_order_status_emails(p_order uuid,p_kind text)
returns void language plpgsql security definer set search_path='' as $$
declare o public.orders; t public.order_tracking; s public.stores; r record; title text; msg text; event text; package jsonb; package_number integer:=0; internal_issue boolean; admin_only boolean;
begin
 select * into o from public.orders where id=p_order;
 select * into t from public.order_tracking where order_id=p_order;
 if t.order_id is null then raise exception 'Order tracking unavailable'; end if;
 if p_kind<>t.status then raise exception 'Status does not match tracking'; end if;
 select * into s from public.stores where id=o.store_id;
 internal_issue:=t.status in ('awaiting_design_approval','on_hold','needs_attention');
 admin_only:=internal_issue or (
  exists(select 1 from public.order_status_history where order_id=o.id and revision=t.revision-1 and status in ('awaiting_design_approval','on_hold','needs_attention'))
  and t.status=coalesce((select status from public.order_status_history where order_id=o.id and revision<t.revision and status not in ('awaiting_design_approval','on_hold','needs_attention') order by revision desc limit 1),'preparing')
 );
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
  select o.customer_email as email where not admin_only union all select email from auth.users where id=s.owner_id and not admin_only
  union all select u.email from auth.users u join public.user_roles ur on ur.user_id=u.id where ur.role='admin'
 ) recipients where nullif(btrim(email),'') is not null group by lower(btrim(email)) loop
  insert into public.order_status_emails(order_id,event_key,kind,recipient_email,email_payload)
  values(o.id,event,t.status,r.email,jsonb_build_object('to',jsonb_build_array(r.email),'subject',title||' — '||s.name,'text',msg))
  on conflict(order_id,event_key,recipient_email) do nothing;
 end loop;
 for r in select distinct u.id from auth.users u where (not admin_only and (u.id=s.owner_id or
   (u.email_confirmed_at is not null and lower(btrim(u.email))=lower(btrim(o.customer_email))))) or
   exists(select 1 from public.user_roles ur where ur.user_id=u.id and ur.role='admin') loop
  insert into public.notifications(recipient_id,store_id,title,message,href,event_key)
  values(r.id,o.store_id,title,'Order '||o.id||' · '||s.name,case when internal_issue then '/dashboard/admin/orders/'||o.id else '/track/'||t.token end,'order-status:'||o.id||':'||t.revision)
  on conflict(recipient_id,event_key) where event_key is not null do nothing;
 end loop;
end $$;



create table public.order_design_proofs (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.orders(id) on delete cascade,
 printful_store_id text not null,
 supplier_sheet_id bigint not null,
 confirm_hash text not null,
 version text not null,
 status text not null,
 preview jsonb not null,
 provider_updated_at timestamptz,
 checked_at timestamptz not null default now(),
 action_state text not null default 'idle' check(action_state in ('idle','in_flight','uncertain')),
 action_by uuid,
 action_at timestamptz,
 action_message text,
 unique(printful_store_id,supplier_sheet_id)
);
alter table public.order_design_proofs enable row level security;
revoke all on public.order_design_proofs from public,anon,authenticated;
grant select,insert,update on public.order_design_proofs to service_role;
create index order_design_proofs_order on public.order_design_proofs(order_id);
alter table public.order_status_emails drop constraint order_status_emails_kind_check;
alter table public.order_status_emails add constraint order_status_emails_kind_check check(kind in ('fulfilling','recovered','received','preparing','in_production','on_hold','awaiting_design_approval','partially_shipped','shipped','delivered','needs_attention','canceled','refunded','design_proof'));

create function private.notify_admin_design_proof() returns trigger language plpgsql security definer set search_path='' as $$
declare r record; v_store_id public.stores.id%TYPE; store_name text; event text; title text:='Design proof ready for review'; link text;
begin
 if new.status<>'waiting_for_action' then return new; end if;
 if exists(select 1 from public.orders where id=new.order_id and status in ('refunded','failed')) then return new; end if;
 if tg_op='UPDATE' and new.version=old.version then return new; end if;
 select o.store_id,s.name into v_store_id,store_name from public.orders o join public.stores s on s.id=o.store_id where o.id=new.order_id;
 event:='design-proof:'||new.id||':'||new.version;
 link:='/dashboard/admin/orders/'||new.order_id;
 for r in select u.id,u.email from auth.users u where nullif(btrim(u.email),'') is not null and exists(select 1 from public.user_roles ur where ur.user_id=u.id and ur.role='admin') loop
  insert into public.order_status_emails(order_id,event_key,kind,recipient_email,email_payload)
  values(new.order_id,event,'design_proof',lower(btrim(r.email)),jsonb_build_object('to',jsonb_build_array(lower(btrim(r.email))),'subject',title||' — '||store_name,'text','A new or revised Printful proof is ready for admin review. Order '||new.order_id||E'\n\nReview the latest proof, approve it, or request changes in VeryMerch: https://www.verymerch.com'||link||E'\n\nStore owners and buyers have not been notified.'))
  on conflict(order_id,event_key,recipient_email) do nothing;
  insert into public.notifications(recipient_id,store_id,title,message,href,event_key)
  values(r.id,v_store_id,title,'A new or revised design proof is ready for '||store_name,link,event)
  on conflict(recipient_id,event_key) where event_key is not null do nothing;
 end loop;
 return new;
end $$;
revoke all on function private.notify_admin_design_proof() from public,anon,authenticated;
create trigger notify_admin_design_proof after insert or update of version,status on public.order_design_proofs for each row execute function private.notify_admin_design_proof();
create or replace function public.claim_order_status_email(p_id uuid default null)
returns setof public.order_status_emails language plpgsql security invoker set search_path='' as $$
begin
 update public.order_status_emails e set email_status='skipped',last_error='Admin access required'
 where e.email_status='pending' and e.kind in ('design_proof','awaiting_design_approval','on_hold','needs_attention') and not exists(select 1 from auth.users u join public.user_roles r on r.user_id=u.id where r.role='admin' and lower(btrim(u.email))=lower(btrim(e.recipient_email)));
 update public.order_status_emails e set email_status='skipped',last_error='Superseded by a newer status'
 from public.order_tracking t where t.order_id=e.order_id and e.email_status='pending'
 and e.kind<>'design_proof' and e.event_key<>('status:'||t.revision||':'||t.status);
 update public.order_status_emails set email_status='failed',last_error='Delivery window expired or retry limit reached'
 where email_status='pending' and available_at<=now() and (attempts>=5 or created_at<=now()-interval '23 hours');
 return query update public.order_status_emails set attempts=attempts+1,available_at=now()+interval '2 minutes'
 where id=(select id from public.order_status_emails where email_status='pending' and available_at<=now()
  and (p_id is null or id=p_id) and attempts<5 and created_at>now()-interval '23 hours'
  order by available_at limit 1 for update skip locked) returning *;
end $$;
