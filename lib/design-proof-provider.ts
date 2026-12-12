import { printfulCredentials } from './printful-connection';
import type { ApprovalSheet } from './design-proof-data';

async function request(path: string, storeId: string, body?: unknown) {
  const credentials = await printfulCredentials(storeId);
  const response = await fetch('https://api.printful.com' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${credentials.token}`, 'X-PF-Store-Id': credentials.storeId, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: 'no-store', signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error('Printful could not complete the proof request.');
  return (await response.json()).result;
}
export async function listApprovalSheets(storeId: string): Promise<ApprovalSheet[]> {
  const sheets = await request('/approval-sheets', storeId);
  if (!Array.isArray(sheets)) throw new Error('Printful returned an invalid proof list.');
  return sheets;
}
export async function submitProofAction(storeId: string, hash: string, action: 'approve' | 'request_changes', message: string) {
  const query = '?confirm_hash=' + encodeURIComponent(hash);
  return action === 'approve'
    ? request('/approval-sheets' + query, storeId, { status: 'approved' })
    : request('/approval-sheets/changes' + query, storeId, { message: message.trim(), files: [] });
}
