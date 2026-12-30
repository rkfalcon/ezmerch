-- Existing ledger rows and payments keep v1. Only explicitly tagged new payments use v2.
alter table public.owner_earnings
 add column processing_fee_cents integer check(processing_fee_cents >= 0),
 add column gross_owner_cents integer check(gross_owner_cents >= 0),
 add column processing_fee_shortfall_cents integer not null default 0 check(processing_fee_shortfall_cents >= 0);

-- Keep the three-argument v1 RPC for already-created payments and rolling deployments.
create function public.record_owner_earning(p_order uuid,p_sold_at timestamptz,p_production integer,p_policy text)
returns void language plpgsql set search_path='' as $$
declare o public.orders; share integer;
begin
 if p_policy <> 'owner-margin-70-30-owner-fees-v2' then raise exception 'Unsupported earnings policy'; end if;
 select * into strict o from public.orders where id=p_order;
 if p_production<0 or p_production>o.subtotal_cents then raise exception 'Invalid production cost'; end if;
 share := round((o.subtotal_cents-p_production)*0.7);
 insert into public.owner_earnings(order_id,store_id,policy_version,sold_at,deadline_at,production_cost_cents,original_owner_cents,gross_owner_cents,owner_cents)
 values(o.id,o.store_id,p_policy,p_sold_at,p_sold_at+interval '720 hours',p_production,share,share,0)
 on conflict(order_id) do nothing;
end; $$;
revoke all on function public.record_owner_earning(uuid,timestamptz,integer,text) from public,anon,authenticated;
grant execute on function public.record_owner_earning(uuid,timestamptz,integer,text) to service_role;
