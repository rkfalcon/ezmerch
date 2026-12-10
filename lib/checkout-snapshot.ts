import { createAdminClient } from "@/lib/supabase/admin";
import type { createOrderFromPayment } from "@/lib/orders";
import type Stripe from "stripe";

type Order = Parameters<typeof createOrderFromPayment>[0];
type CheckoutPayload = Pick<Order, "items" | "shippingAddress">;

// Keep the full fulfillment payload outside Stripe's 500-character metadata values.
export async function saveCheckoutSnapshot(
  storeId: string,
  totalCents: number,
  payload: CheckoutPayload,
): Promise<string> {
  const { data, error } = await createAdminClient()
    .from("checkout_snapshots")
    .insert({ store_id: storeId, total_cents: totalCents, items: payload.items, shipping_address: payload.shippingAddress })
    .select("id")
    .single();
  if (error || !data?.id) throw new Error("Checkout snapshot could not be saved");
  return data.id;
}

export async function loadCheckoutSnapshot(payment: Stripe.PaymentIntent): Promise<CheckoutPayload> {
  const metadata = payment.metadata;
  if (!metadata.checkout_snapshot_id) {
    // Already-created PaymentIntents must continue to work after deployment.
    const items = JSON.parse(metadata.items || "null");
    const shippingAddress = JSON.parse(metadata.shipping_address || "null");
    if (!Array.isArray(items) || !items.length || !shippingAddress?.address1) {
      throw new Error("Legacy checkout payload is missing");
    }
    return { items, shippingAddress };
  }
  const { data, error } = await createAdminClient()
    .from("checkout_snapshots")
    .select("store_id,total_cents,items,shipping_address")
    .eq("id", metadata.checkout_snapshot_id)
    .single();
  if (error || !data || data.store_id !== metadata.store_id || data.total_cents !== payment.amount ||
      !Array.isArray(data.items) || !data.items.length || !data.shipping_address?.address1) {
    throw new Error("Checkout snapshot is missing or does not match the payment");
  }
  return { items: data.items, shippingAddress: data.shipping_address };
}
