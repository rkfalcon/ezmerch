import { createAdminClient } from './supabase/admin';
import { listApprovalSheets } from './design-proof-provider';
import { proofPreview, proofVersion, type ApprovalSheet } from './design-proof-data';

export async function saveDesignProof(orderId: string, storeId: string, sheet: ApprovalSheet, db = createAdminClient()) {
  const { data: previous, error } = await db.from('order_design_proofs').select('*')
    .eq('printful_store_id', storeId).eq('supplier_sheet_id', sheet.id).maybeSingle();
  if (error) throw error;
  if (previous && previous.order_id !== orderId) throw new Error('Proof does not belong to this order.');
  const version = proofVersion(sheet);
  const patch = { order_id: orderId, printful_store_id: storeId, supplier_sheet_id: sheet.id,
    confirm_hash: sheet.confirm_hash, version, status: sheet.status, preview: proofPreview(sheet),
    provider_updated_at: sheet.updated_at, checked_at: new Date().toISOString() };
  if (!previous) {
    const { error: insertError } = await db.from('order_design_proofs').insert(patch);
    // A parallel webhook may already have inserted this proof. Retrying is safe and does not reassign it.
    if (insertError) throw insertError;
    return;
  }
  if (previous.action_state === 'in_flight') return;
  // A provider read can briefly lag a successful action. Never reopen that same proof.
  if (sheet.status === 'waiting_for_action' && previous.version === version &&
      ['approved', 'changes_requested'].includes(previous.status)) return;
  const resolved = sheet.status !== 'waiting_for_action' || previous.version !== version;
  const { error: updateError } = await db.from('order_design_proofs').update({ ...patch,
    action_state: resolved ? 'idle' : previous.action_state,
  }).eq('id', previous.id).eq('version', previous.version).eq('action_state', previous.action_state);
  if (updateError) throw updateError;
}

// Approval hashes come from the authenticated order-specific webhook, never product-name matching.
export async function captureDesignProofs(supplierOrderId: number, storeId: string, hashes: string[]) {
  if (!hashes.length) return;
  const db = createAdminClient();
  const { data: order, error } = await db.from('orders').select('id,status').eq('printful_order_id', supplierOrderId)
    .eq('printful_store_id', storeId).maybeSingle();
  if (error) throw error;
  if (!order || ['refunded', 'failed'].includes(order.status)) return;
  const sheets = await listApprovalSheets(storeId);
  for (const hash of new Set(hashes)) {
    const sheet = sheets.find(s => s.confirm_hash === hash);
    if (!sheet) throw new Error('Approval proof is not available yet; retry the webhook.');
    await saveDesignProof(order.id, storeId, sheet, db);
  }
}

export async function syncDesignProofs(orderId?: string) {
  const db = createAdminClient();
  let query = db.from('order_design_proofs').select('*').order('checked_at').limit(100);
  if (orderId) query = query.eq('order_id', orderId);
  const { data: proofs, error } = await query;
  if (error) throw error;
  const accounts = new Map<string, ApprovalSheet[]>();
  for (const proof of proofs ?? []) {
    let sheets = accounts.get(proof.printful_store_id);
    if (!sheets) { sheets = await listApprovalSheets(proof.printful_store_id); accounts.set(proof.printful_store_id, sheets); }
    const current = sheets.find(s => s.id === proof.supplier_sheet_id);
    if (current) await saveDesignProof(proof.order_id, proof.printful_store_id, current, db);
    else if (proof.action_state !== 'in_flight') {
      const { error: missingError } = await db.from('order_design_proofs').update({
        status: proof.status === 'approved' ? 'approved' : 'unavailable', checked_at: new Date().toISOString(),
      }).eq('id', proof.id).eq('version', proof.version).eq('action_state', proof.action_state);
      if (missingError) throw missingError;
    }
  }
  return { checked: proofs?.length ?? 0 };
}
