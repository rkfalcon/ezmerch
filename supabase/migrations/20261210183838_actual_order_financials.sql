create table public.order_actual_financials (
 order_id uuid primary key references public.orders(id) on delete cascade,
 printful_total_cents integer check(printful_total_cents>=0),
 printful_costs jsonb,
 printful_status text,
 printful_error text,
 stripe_fee_cents integer,
 stripe_net_cents integer,
 stripe_received_cents integer,
 stripe_refunded_cents integer,
 stripe_livemode boolean,
 stripe_error text,
 tax_liability_cents integer,
 checked_at timestamptz,
 printful_checked_at timestamptz,
 stripe_checked_at timestamptz
);
alter table public.order_actual_financials enable row level security;
revoke all on public.order_actual_financials from public,anon,authenticated;
grant select,insert,update on public.order_actual_financials to service_role;
insert into public.order_actual_financials(order_id) select id from public.orders;
create function private.initialize_order_actual_financials() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.order_actual_financials(order_id) values(new.id) on conflict do nothing;
 return new;
end $$;
revoke all on function private.initialize_order_actual_financials() from public,anon,authenticated;
create trigger initialize_order_actual_financials after insert on public.orders for each row execute function private.initialize_order_actual_financials();
