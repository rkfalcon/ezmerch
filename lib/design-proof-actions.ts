import { createAdminClient } from './supabase/admin';
import { listApprovalSheets, submitProofAction } from './design-proof-provider';
import { validateProofAction } from './design-proof-data';
import { saveDesignProof } from './design-proofs';

// Caller must authenticate an admin before invoking this server-only service.
export async function actOnDesignProof(input: { orderId: string; proofId: string; version: string; action: 'approve' | 'request_changes'; message: string }, adminId: string,
  deps = { db: createAdminClient(), list: listApprovalSheets, submit: submitProofAction }) {
  const { db } = deps;
  const { data: proof, error } = await db.from('order_design_proofs').select('*,orders!inner(status)').eq('id', input.proofId).eq('order_id', input.orderId).single();
  if (error || !proof) throw new Error('Proof not found for this order.');
  if (['refunded', 'failed'].includes(proof.orders.status)) throw new Error('This order has been canceled or refunded. Do not approve its artwork.');
  if (proof.action_state !== 'idle') throw new Error('An action is already pending. Refresh to check the result before trying again.');
  if (proof.status !== 'waiting_for_action') throw new Error('This proof is no longer awaiting review. Refresh to see the current result.');
  const sheet = (await deps.list(proof.printful_store_id)).find(s => s.id === proof.supplier_sheet_id);
  if (sheet) await saveDesignProof(proof.order_id, proof.printful_store_id, sheet, db);
  validateProofAction(sheet, input.version, input.action, input.message);
  if (proof.version !== input.version) throw new Error('Refresh and review the latest proof before taking action.');
  const { data: locked, error: lockError } = await db.from('order_design_proofs').update({
    action_state: 'in_flight', action_by: adminId, action_at: new Date().toISOString(),
    action_message: input.action === 'approve' ? 'Approved design' : input.message.trim(),
  }).eq('id', proof.id).eq('version', input.version).eq('status', 'waiting_for_action').eq('action_state', 'idle').select('id');
  if (lockError || !locked?.length) throw new Error('Another admin updated this proof. Refresh before taking action.');
  try {
    await deps.submit(proof.printful_store_id, sheet!.confirm_hash, input.action, input.message);
    const { error: saveError } = await db.from('order_design_proofs').update({
      status: input.action === 'approve' ? 'approved' : 'changes_requested', action_state: 'idle', checked_at: new Date().toISOString(),
    }).eq('id', proof.id).eq('version', input.version).eq('action_state', 'in_flight');
    if (saveError) throw saveError;
  } catch {
    await db.from('order_design_proofs').update({ action_state: 'uncertain' }).eq('id', proof.id).eq('action_state', 'in_flight');
    throw new Error('The result could not be confirmed. Refresh to reconcile with Printful; do not submit the action again until its status is confirmed.');
  }
}
