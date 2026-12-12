-- Raw supplier/payment fields stay server-only, including via the Data API.
revoke select on public.orders,public.order_items from public,anon,authenticated;
grant select(id,store_id,customer_id,customer_email,status,subtotal_cents,shipping_cents,tax_cents,total_cents,platform_fee_cents,created_at,updated_at) on public.orders to authenticated;
grant select(id,order_id,product_id,quantity,price_cents) on public.order_items to authenticated;

create table public.order_tracking (
 order_id uuid primary key references public.orders(id) on delete cascade,
 token uuid not null unique default gen_random_uuid(),
 status text not null check(status in ('received','preparing','in_production','on_hold','partially_shipped','shipped','delivered','needs_attention','canceled','refunded')),
 revision integer not null default 1,
 changed_at timestamptz not null default now(),
 checked_at timestamptz,
 sync_error boolean not null default false
);
create table public.order_status_history (
 id bigint generated always as identity primary key,
 order_id uuid not null references public.orders(id) on delete cascade,
 status text not null,
 revision integer not null,
 created_at timestamptz not null default now(),
 unique(order_id,revision)
);
alter table public.order_tracking enable row level security;
alter table public.order_status_history enable row level security;
revoke all on public.order_tracking,public.order_status_history from public,anon,authenticated;
grant select,insert,update on public.order_tracking to service_role;
grant select,insert on public.order_status_history to service_role;
grant usage,select on sequence public.order_status_history_id_seq to service_role;

insert into public.order_tracking(order_id,status)
select id,case status when 'pending' then 'received' when 'paid' then 'received' when 'fulfilling' then 'preparing'
 when 'fulfillment_failed' then 'needs_attention' when 'failed' then 'canceled' else status end from public.orders;
insert into public.order_status_history(order_id,status,revision) select order_id,status,revision from public.order_tracking;

-- Replace the older emails with one unified transition event, including in-app alerts.
drop trigger order_status_email on public.orders;
drop trigger order_fulfillment_problem on public.orders;
alter table public.order_status_emails drop constraint order_status_emails_kind_check;
alter table public.order_status_emails add constraint order_status_emails_kind_check check(kind in
 ('fulfilling','recovered','received','preparing','in_production','on_hold','partially_shipped','shipped','delivered','needs_attention','canceled','refunded'));

create or replace function private.enqueue_order_status_emails(p_order uuid,p_kind text)
returns void language plpgsql security definer set search_path='' as $$
declare o public.orders; t public.order_tracking; s public.stores; r record; title text; msg text; event text;
begin
 select * into o from public.orders where id=p_order;
 select * into t from public.order_tracking where order_id=p_order;
 if t.order_id is null then raise exception 'Order tracking unavailable'; end if;
 if p_kind<>t.status then raise exception 'Status does not match tracking'; end if;
 select * into s from public.stores where id=o.store_id;
 event:='status:'||t.revision||':'||t.status;
 title:=case t.status when 'received' then 'Order received' when 'preparing' then 'Preparing your order'
 when 'in_production' then 'Your order is being made' when 'on_hold' then 'Order update: temporarily on hold'
 when 'partially_shipped' then 'Part of your order has shipped' when 'shipped' then 'Your order has shipped'
 when 'delivered' then 'Your order has been delivered' when 'needs_attention' then 'Order update: needs attention'
 when 'canceled' then 'Order canceled' when 'refunded' then 'Order refunded' end;
 msg:=title||' — '||s.name||E'\n\nOrder '||o.id||E'\n\n';
 if t.status in ('needs_attention','on_hold') then msg:=msg||'VeryMerch is reviewing this order. Please do not place it again. Contact help@verymerch.com if you need assistance.'||E'\n\n'; end if;
 if t.status='preparing' and exists(select 1 from public.order_status_history where order_id=o.id and revision=t.revision-1 and status in ('needs_attention','on_hold')) then
  msg:=msg||'The earlier fulfillment issue has been resolved. There is no need to place the order again.'||E'\n\n';
 end if;
 msg:=msg||'View status in VeryMerch: https://www.verymerch.com/track/'||t.token||E'\n\nKeep this private tracking link secure. Questions? Contact help@verymerch.com.';
 for r in select lower(btrim(email)) as email from (
  select o.customer_email as email union all select email from auth.users where id=s.owner_id
  union all select u.email from auth.users u join public.user_roles ur on ur.user_id=u.id where ur.role='admin'
 ) recipients where nullif(btrim(email),'') is not null group by lower(btrim(email)) loop
  insert into public.order_status_emails(order_id,event_key,kind,recipient_email,email_payload)
  values(o.id,event,t.status,r.email,jsonb_build_object('to',jsonb_build_array(r.email),'subject',title||' — '||s.name,'text',msg))
  on conflict(order_id,event_key,recipient_email) do nothing;
 end loop;
 for r in select distinct u.id from auth.users u where u.id=s.owner_id or
   (u.email_confirmed_at is not null and lower(btrim(u.email))=lower(btrim(o.customer_email))) or
   exists(select 1 from public.user_roles ur where ur.user_id=u.id and ur.role='admin') loop
  insert into public.notifications(recipient_id,store_id,title,message,href,event_key)
  values(r.id,o.store_id,title,'Order '||o.id||' · '||s.name,'/track/'||t.token,'order-status:'||o.id||':'||t.revision)
  on conflict(recipient_id,event_key) where event_key is not null do nothing;
 end loop;
end $$;

create function private.record_customer_order_status() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.status=old.status then return new; end if;
 insert into public.order_status_history(order_id,status,revision) values(new.order_id,new.status,new.revision) on conflict do nothing;
 perform private.enqueue_order_status_emails(new.order_id,new.status);
 return new;
end $$;
revoke all on function private.record_customer_order_status() from public,anon,authenticated;
create trigger customer_order_status after insert or update of status on public.order_tracking
for each row execute function private.record_customer_order_status();

create function private.sync_customer_order_status() returns trigger language plpgsql security definer set search_path='' as $$
declare target text;
begin
 if tg_op='UPDATE' and new.status=old.status then return new; end if;
 -- Shipment webhooks can represent only one package. Reconciliation verifies all packages.
 if tg_op='UPDATE' and new.status='shipped' then return new; end if;
 target:=case new.status when 'pending' then 'received' when 'paid' then 'received' when 'fulfilling' then 'preparing'
 when 'fulfillment_failed' then 'needs_attention' when 'failed' then 'canceled' else new.status end;
 insert into public.order_tracking(order_id,status) values(new.id,target)
 on conflict(order_id) do update set status=excluded.status,revision=public.order_tracking.revision+1,changed_at=now()
 where public.order_tracking.status<>excluded.status
 -- A partial shipment webhook must not erase more precise supplier-derived progress.
 and not (excluded.status='shipped' and public.order_tracking.status in ('partially_shipped','delivered'));
 return new;
end $$;
revoke all on function private.sync_customer_order_status() from public,anon,authenticated;
create trigger sync_customer_order_status after insert or update of status on public.orders
for each row execute function private.sync_customer_order_status();

create or replace function public.claim_order_status_email(p_id uuid default null)
returns setof public.order_status_emails language plpgsql security invoker set search_path='' as $$
begin
 update public.order_status_emails e set email_status='skipped',last_error='Superseded by a newer status'
 from public.order_tracking t where t.order_id=e.order_id and e.email_status='pending'
 and e.event_key<>('status:'||t.revision||':'||t.status);
 update public.order_status_emails set email_status='failed',last_error='Delivery window expired or retry limit reached'
 where email_status='pending' and available_at<=now() and (attempts>=5 or created_at<=now()-interval '23 hours');
 return query update public.order_status_emails set attempts=attempts+1,available_at=now()+interval '2 minutes'
 where id=(select id from public.order_status_emails where email_status='pending' and available_at<=now()
  and (p_id is null or id=p_id) and attempts<5 and created_at>now()-interval '23 hours'
  order by available_at limit 1 for update skip locked) returning *;
end $$;
