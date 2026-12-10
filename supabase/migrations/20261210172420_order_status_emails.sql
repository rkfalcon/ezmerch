-- Guest buyers need an email outbox independent of auth.users notifications.
create table public.order_status_emails (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.orders(id) on delete cascade,
 event_key text not null,
 kind text not null check(kind in ('fulfilling','recovered','shipped')),
 recipient_email text not null,
 email_payload jsonb not null,
 email_status text not null default 'pending' check(email_status in ('pending','sent','failed','skipped')),
 attempts integer not null default 0,
 available_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 sent_at timestamptz, resend_id text, last_error text,
 unique(order_id,event_key,recipient_email)
);
create index order_status_emails_pending on public.order_status_emails(available_at) where email_status='pending';
alter table public.order_status_emails enable row level security;
revoke all on public.order_status_emails from public,anon,authenticated;
grant select,insert,update on public.order_status_emails to service_role;

-- Service-only, also used for deliberate recovery backfills. No arbitrary recipients.
create function private.enqueue_order_status_emails(p_order uuid,p_kind text)
returns void language plpgsql security definer set search_path='' as $$
declare o public.orders; s public.stores; r record; subject text; message text; event text;
begin
 select * into o from public.orders where id=p_order;
 if not found then raise exception 'Order not found'; end if;
 if p_kind not in ('fulfilling','recovered','shipped') or p_kind is null then raise exception 'Invalid event'; end if;
 if (p_kind in ('fulfilling','recovered') and o.status<>'fulfilling') or (p_kind='shipped' and o.status<>'shipped') then
   raise exception 'Order status does not match email event';
 end if;
 select * into s from public.stores where id=o.store_id;
 event:=case when p_kind='shipped' then 'shipped:'||md5(coalesce(o.tracking_number,'')||'|'||coalesce(o.tracking_url,'')) else p_kind end;
 subject:=case p_kind when 'recovered' then 'Order update: fulfillment issue resolved' when 'shipped' then 'Shipment update' else 'Order accepted for fulfillment' end;
 message:='Order '||o.id||' from '||s.name||E'\n\n'||case p_kind
   when 'recovered' then 'The earlier fulfillment issue has been resolved. This order has been accepted for fulfillment. There is no need to place the order again. It has not shipped yet; we will email a shipment update when tracking becomes available.'
   when 'shipped' then 'A shipment for this order is on its way. Items may ship separately.'
   else 'This order has been accepted for fulfillment. It has not shipped yet; we will email a shipment update when tracking becomes available.' end;
 if p_kind='shipped' then
   if nullif(o.tracking_number,'') is not null then message:=message||E'\n\nTracking number: '||o.tracking_number; end if;
   if o.tracking_url ~ '^https?://' then message:=message||E'\nTrack shipment: '||o.tracking_url; end if;
   if nullif(o.tracking_number,'') is null and nullif(o.tracking_url,'') is null then message:=message||E'\nTracking details are not available yet.'; end if;
 end if;
 for r in
   select lower(btrim(email)) as email, bool_or(is_admin) as is_admin, bool_or(is_owner) as is_owner
   from (
     select o.customer_email as email,false as is_admin,false as is_owner
     union all select u.email,false,true from auth.users u where u.id=s.owner_id
     union all select u.email,true,false from auth.users u join public.user_roles ur on ur.user_id=u.id where ur.role='admin'
   ) recipients where nullif(btrim(email),'') is not null group by lower(btrim(email))
 loop
   insert into public.order_status_emails(order_id,event_key,kind,recipient_email,email_payload)
   values(o.id,event,p_kind,r.email,jsonb_build_object('to',jsonb_build_array(r.email),'subject',subject||' — '||s.name,
     'text',message||case when r.is_admin then E'\n\nView order: https://www.verymerch.com/dashboard/admin/orders'
       when r.is_owner then E'\n\nView order: https://www.verymerch.com/dashboard/store/orders' else '' end||E'\n\nQuestions? Contact help@verymerch.com.'))
   on conflict(order_id,event_key,recipient_email) do nothing;
 end loop;
end $$;
revoke all on function private.enqueue_order_status_emails(uuid,text) from public,anon,authenticated;
grant usage on schema private to service_role;
grant execute on function private.enqueue_order_status_emails(uuid,text) to service_role;
create function public.enqueue_order_status_emails(p_order uuid,p_kind text)
returns void language sql security invoker set search_path='' as $$
 select private.enqueue_order_status_emails(p_order,p_kind);
$$;
revoke all on function public.enqueue_order_status_emails(uuid,text) from public,anon,authenticated;
grant execute on function public.enqueue_order_status_emails(uuid,text) to service_role;

create function private.queue_order_status_email() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.status='fulfilling' and old.status is distinct from new.status then
   perform public.enqueue_order_status_emails(new.id,case when old.status in ('fulfillment_failed','failed') then 'recovered' else 'fulfilling' end);
 elsif new.status='shipped' and (old.status is distinct from new.status or old.tracking_number is distinct from new.tracking_number or old.tracking_url is distinct from new.tracking_url) then
   perform public.enqueue_order_status_emails(new.id,'shipped');
 end if;
 return new;
end $$;
revoke all on function private.queue_order_status_email() from public,anon,authenticated;
create trigger order_status_email after update of status,tracking_number,tracking_url on public.orders
for each row execute function private.queue_order_status_email();

create function public.claim_order_status_email(p_id uuid default null)
returns setof public.order_status_emails language plpgsql security invoker set search_path='' as $$
begin
 -- Do not send obsolete acceptance messages after a failure/refund/shipment.
 update public.order_status_emails e set email_status='skipped',last_error='Order status superseded this update'
 from public.orders o where o.id=e.order_id and e.email_status='pending' and
   ((e.kind in ('fulfilling','recovered') and o.status<>'fulfilling') or
    (e.kind='shipped' and o.status not in ('shipped','delivered')));
 -- Provider idempotency lasts 24 hours. Never retry ambiguous sends outside it.
 update public.order_status_emails set email_status='failed',last_error='Delivery window expired or retry limit reached'
 where email_status='pending' and available_at<=now() and (attempts>=5 or created_at<=now()-interval '23 hours');
 return query update public.order_status_emails set attempts=attempts+1,available_at=now()+interval '2 minutes'
 where id=(select id from public.order_status_emails where email_status='pending' and available_at<=now()
  and (p_id is null or id=p_id) and attempts<5 and created_at>now()-interval '23 hours'
  order by available_at limit 1 for update skip locked) returning *;
end $$;
revoke all on function public.claim_order_status_email(uuid) from public,anon,authenticated;
grant execute on function public.claim_order_status_email(uuid) to service_role;
