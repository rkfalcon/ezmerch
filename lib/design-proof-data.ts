import { createHash } from 'node:crypto';

export interface ApprovalSheet {
  id: number;
  confirm_hash: string;
  status: string;
  updated_at: string;
  submitted_design?: string;
  recommended_design?: string;
  product_name?: string;
  placement_label?: string;
  issues?: Array<{ topic: string; description: string }>;
  recommended_options?: { thread_colors?: string[] };
}

export function proofVersion(sheet: ApprovalSheet) {
  return createHash('sha256').update(JSON.stringify([
    sheet.id, sheet.updated_at, sheet.submitted_design, sheet.recommended_design,
    sheet.issues, sheet.recommended_options,
  ])).digest('hex');
}

export function proofImageUrl(value?: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'files.cdn.printful.com' ? url.href : null;
  } catch { return null; }
}

export function proofPreview(sheet: ApprovalSheet) {
  return {
    productName: sheet.product_name ?? 'Ordered product',
    placement: sheet.placement_label ?? '',
    submittedImage: proofImageUrl(sheet.submitted_design),
    recommendedImage: proofImageUrl(sheet.recommended_design),
    colors: (sheet.recommended_options?.thread_colors ?? []).filter(c => /^#[0-9a-f]{6}$/i.test(c)),
    issues: (sheet.issues ?? []).map(i => ({ topic: i.topic, description: i.description.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() })),
  };
}

export function validateProofAction(sheet: ApprovalSheet | undefined, version: string, action: string, message: string) {
  if (!sheet || sheet.status !== 'waiting_for_action' || proofVersion(sheet) !== version)
    throw new Error('This proof has changed or is no longer awaiting review. Refresh and review the latest proof.');
  if (action !== 'approve' && action !== 'request_changes') throw new Error('Invalid proof action.');
  if (action === 'request_changes' && (!message.trim() || message.trim().length > 4000))
    throw new Error('Describe the changes in 1–4,000 characters.');
}
