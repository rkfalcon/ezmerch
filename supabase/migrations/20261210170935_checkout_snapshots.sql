-- Immutable fulfillment payloads; retain them for delayed/retried payment webhooks.
create table public.checkout_snapshots (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id),
  total_cents bigint not null check (total_cents >= 0),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) > 0),
  shipping_address jsonb not null check (jsonb_typeof(shipping_address) = 'object'),
  created_at timestamptz not null default now()
);
create index checkout_snapshots_store_id_idx on public.checkout_snapshots(store_id);
alter table public.checkout_snapshots enable row level security;
revoke all on public.checkout_snapshots from public, anon, authenticated, service_role;
grant select, insert on public.checkout_snapshots to service_role;
