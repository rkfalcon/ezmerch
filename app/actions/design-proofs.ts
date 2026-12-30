'use server';
import { requireAdmin } from '@/lib/auth';
import { actOnDesignProof } from '@/lib/design-proof-actions';
import { revalidatePath } from 'next/cache';

export async function reviewDesignProof(input: { orderId: string; proofId: string; version: string; action: 'approve' | 'request_changes'; message: string }) {
  const admin = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(input.orderId) || !/^[0-9a-f-]{36}$/i.test(input.proofId) || !/^[0-9a-f]{64}$/.test(input.version))
    return { error: 'Invalid proof reference.' };
  try {
    await actOnDesignProof(input, admin.id);
    revalidatePath(`/dashboard/admin/orders/${input.orderId}`);
    return { success: input.action === 'approve' ? 'Design approved. Printful will resume production when all holds are resolved.' : 'Changes requested. Admins will receive an email when a revised proof is ready.' };
  } catch (error) {
    return { error: error instanceof Error && !error.message.includes('://') ? error.message : 'The proof action could not be completed.' };
  }
}

export async function clarifyDesignProof(input: { orderId: string; proofId: string; message: string }) {
  const admin = await requireAdmin();
  if (!input.message?.trim() || input.message.trim().length > 4000) return { error: 'Describe the clarification in 1–4,000 characters.' };
  const { createAdminClient } = await import('@/lib/supabase/admin');
  const { createHash } = await import('node:crypto');
  const db = createAdminClient();
  const { data: proof, error } = await db.from('order_design_proofs').select('id,supplier_sheet_id,status,orders!inner(printful_order_id)')
    .eq('id', input.proofId).eq('order_id', input.orderId).single();
  if (error || !proof || proof.status !== 'changes_requested') return { error: 'This proof is not awaiting requested changes. Refresh to review its current status.' };
  if (!admin.email || !process.env.RESEND_API_KEY || !process.env.NOTIFICATION_FROM_EMAIL) return { error: 'Support email is not configured.' };
  const order = proof.orders as unknown as { printful_order_id: number };
  const message = input.message.trim();
  const key = createHash('sha256').update(proof.id + ':' + message).digest('hex');
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `design-clarification-${key}` },
      body: JSON.stringify({ from: process.env.NOTIFICATION_FROM_EMAIL, to: ['support@printful.com'], reply_to: admin.email,
        subject: `Order #PF${order.printful_order_id} — design revision clarification`,
        text: `Hello Printful Graphics Support,\n\nPlease add this clarification to the pending design changes for order #PF${order.printful_order_id}, approval sheet ${proof.supplier_sheet_id}:\n\n${message}\n\nThis is a clarification, not approval of the current proof. Please send the revised proof for VeryMerch admin review before production and confirm the clarification reached the designer.\n\nPlease reply to ${admin.email}.\n\nThank you,\nVeryMerch`,
      }), signal: AbortSignal.timeout(15000),
    });
    if (!response.ok || !(await response.json()).id) return { error: 'Email delivery was not confirmed. Please retry or contact Printful directly.' };
    const { error: saveError } = await db.from('order_design_proofs').update({ action_message: 'Clarification emailed to Printful support: ' + message, action_by: admin.id, action_at: new Date().toISOString() }).eq('id', proof.id);
    revalidatePath(`/dashboard/admin/orders/${input.orderId}`);
    return { success: saveError ? 'Clarification emailed to Printful support. The local action note could not be saved.' : 'Clarification emailed to Printful support. Their reply will go to your admin email.' };
  } catch { return { error: 'Email delivery was not confirmed. Retrying the same message will not send a duplicate within 24 hours.' }; }
}
