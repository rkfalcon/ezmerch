import { createAdminClient } from './supabase/admin';
import { getOrder } from './printful';

// Verify the current provider state so a delayed approval webhook cannot reopen a completed order.
export async function recordDesignApprovalHold(
  supplierOrderId: number,
  storeId: string,
  db = createAdminClient(),
  fetchOrder = getOrder,
) {
  const supplier = await fetchOrder(supplierOrderId, storeId);
  if (supplier.status !== 'onhold') return;
  const { data: order, error } = await db.from('orders').select('id,status')
    .eq('printful_order_id', supplierOrderId).eq('printful_store_id', storeId).maybeSingle();
  if (error) throw error;
  if (!order || ['refunded', 'failed'].includes(order.status)) return;
  const { data: tracking, error: readError } = await db.from('order_tracking').select('revision,status')
    .eq('order_id', order.id).single();
  if (readError) throw readError;
  if (tracking.status === 'awaiting_design_approval') return;
  const { data: updated, error: saveError } = await db.from('order_tracking').update({
    status: 'awaiting_design_approval', revision: tracking.revision + 1,
    changed_at: new Date().toISOString(), checked_at: new Date().toISOString(), sync_error: false,
  }).eq('order_id', order.id).eq('revision', tracking.revision).select('order_id');
  if (saveError) throw saveError;
  if (!updated?.length) throw new Error('Order status changed concurrently; retry approval event');
}
