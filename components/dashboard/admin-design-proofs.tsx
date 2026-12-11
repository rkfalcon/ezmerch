import Image from 'next/image';
import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { syncDesignProofs } from '@/lib/design-proofs';
import type { proofPreview } from '@/lib/design-proof-data';
import { DesignProofControls } from './design-proof-controls';

const labels: Record<string,string> = { waiting_for_action: 'Ready for admin review', changes_requested: 'Revised proof requested', approved: 'Approved', unavailable: 'Proof is no longer available from Printful' };
export async function AdminDesignProofs({ orderId }: { orderId: string }) {
  await requireAdmin();
  let refreshFailed = false;
  try { await syncDesignProofs(orderId); } catch { refreshFailed = true; }
  const { data: proofs, error } = await createAdminClient().from('order_design_proofs')
    .select('id,version,status,preview,provider_updated_at,checked_at,action_state,action_message,action_at')
    .eq('order_id', orderId).order('provider_updated_at', { ascending: false });
  if (error) return <p role="alert">Design proofs could not be loaded. Refresh to try again.</p>;
  if (!proofs?.length) return null;
  return <section className="rounded-lg border p-5 space-y-5" aria-label="Admin design review">
    <div><h2 className="text-lg font-semibold">Design proofs · Admin only</h2>
      <p className="text-sm text-muted-foreground">Review artwork and resolve design issues here. Owners and buyers do not see these proofs or receive these alerts.</p></div>
    {refreshFailed && <p role="alert" className="text-sm text-destructive">Printful could not be refreshed. Saved previews are shown; actions are disabled until a live refresh succeeds.</p>}
    {proofs.map(proof => {
      const preview = proof.preview as ReturnType<typeof proofPreview>;
      return <article key={proof.id} className="space-y-4 rounded-md border p-4">
        <div><h3 className="font-semibold">{preview.productName}</h3><p className="text-sm">{preview.placement} · {labels[proof.status] ?? 'Under review'}</p>
          {proof.provider_updated_at && <p className="text-xs text-muted-foreground">Proof updated {new Date(proof.provider_updated_at).toLocaleString('en-US', { timeZone: 'America/New_York' })} ET</p>}</div>
        <div className="grid gap-4 sm:grid-cols-2">{[
          ['Submitted design', preview.submittedImage], ['Recommended embroidery', preview.recommendedImage],
        ].map(([label, url]) => <figure key={label} className="space-y-2"><figcaption className="text-sm font-medium">{label}</figcaption>
          {url ? <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Enlarge ${label}`}><Image unoptimized src={url} alt={label!} width={600} height={400} className="h-64 w-full rounded border bg-neutral-100 object-contain" /></a> : <p>Preview unavailable.</p>}
        </figure>)}</div>
        <p className="text-xs text-muted-foreground">Click a preview to enlarge. Thread colors can look different on the finished product.</p>
        {preview.colors.length > 0 && <div className="flex flex-wrap items-center gap-3 text-sm"><span>Proposed thread colors:</span>{preview.colors.map(color => <span key={color} className="inline-flex items-center gap-1"><span className="inline-block size-5 rounded border" style={{ backgroundColor: color }} />{color}</span>)}</div>}
        {preview.issues.map((issue, index) => <div key={index} className="text-sm"><h4 className="font-semibold">{issue.topic}</h4><p className="text-muted-foreground">{issue.description}</p></div>)}
        {proof.action_message && <div className="rounded bg-muted p-3 text-sm"><p className="font-medium">Last admin action</p><p className="whitespace-pre-wrap">{proof.action_message}</p></div>}
        {proof.status === 'changes_requested' && <p className="text-sm">Waiting for Printful’s revised proof. Admins will receive an email when it is ready.</p>}
        {proof.action_state !== 'idle' && <p role="alert" className="text-sm">An action is pending confirmation. Refresh to check Printful’s latest state. If it remains unresolved, check the order in Printful before taking further action.</p>}
        {proof.status === 'changes_requested' && proof.action_state === 'idle' && <DesignProofControls key={`clarify-${proof.version}`} clarification orderId={orderId} proofId={proof.id} version={proof.version} />}
        {!refreshFailed && proof.status === 'waiting_for_action' && proof.action_state === 'idle' && <DesignProofControls key={proof.version} orderId={orderId} proofId={proof.id} version={proof.version} />}
      </article>;
    })}
  </section>;
}
