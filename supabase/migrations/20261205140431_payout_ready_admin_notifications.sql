-- Readiness is written only after server-side Stripe verification. Reuse the
-- admin outbox so notification creation and readiness commit atomically.
create function private.notify_store_payouts_ready() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s public.stores;
begin
  if tg_op = 'UPDATE' and old.stripe_account_id = new.stripe_account_id then
    return new;
  end if;
  select * into s from public.stores where id = new.store_id
    and claimed and owner_id is not null and stripe_account_id = new.stripe_account_id;
  if not found then return new; end if;
  perform private.notify_admins(
    'Store payouts ready',
    s.name || ' (/' || s.slug || ') has completed Stripe payout setup. ' ||
    'Stripe confirms that payments and payouts are enabled and transfers are active. ' ||
    'This is a setup confirmation, not a bank payout confirmation.',
    '/dashboard/admin/stores/' || s.id,
    'store-payouts-ready:' || s.id,
    s.id
  );
  return new;
end;
$$;
revoke all on function private.notify_store_payouts_ready() from public, anon, authenticated;
create trigger store_payouts_ready_admin_notify
after insert or update of stripe_account_id on public.store_payout_readiness
for each row execute function private.notify_store_payouts_ready();
