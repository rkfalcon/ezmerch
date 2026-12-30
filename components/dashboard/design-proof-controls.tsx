'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { reviewDesignProof, clarifyDesignProof } from '@/app/actions/design-proofs';
import { Button } from '@/components/ui/button';

export function DesignProofControls({ orderId, proofId, version, clarification = false }: { orderId: string; proofId: string; version: string; clarification?: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState('');
  const [completed, setCompleted] = useState(false);
  const [pending, startTransition] = useTransition();
  function submit(action: 'approve' | 'request_changes') {
    startTransition(async () => {
      try {
        const response = clarification ? await clarifyDesignProof({ orderId, proofId, message }) : await reviewDesignProof({ orderId, proofId, version, action, message });
        setResult(response.error ?? response.success ?? '');
        if (response.success) { setCompleted(true); setConfirming(false); }
        router.refresh();
      } catch { setResult('The request could not be confirmed. Refresh before trying again.'); }
    });
  }
  return <div className="space-y-3 border-t pt-4">
    <label className="block text-sm font-medium" htmlFor={`changes-${proofId}`}>{clarification ? 'Clarification for Printful support' : 'Changes to request from Printful'}</label>
    <textarea id={`changes-${proofId}`} value={message} onChange={e => setMessage(e.target.value)} maxLength={4000}
      placeholder="Describe the colors, lettering, or other details that should change." disabled={pending || completed}
      className="w-full rounded-md border p-3 text-sm" rows={3} />
    <div className="flex flex-wrap gap-3">
      <Button variant="outline" disabled={pending || completed || !message.trim()} onClick={() => submit('request_changes')}>{clarification ? 'Send clarification to Printful support' : 'Request changes'}</Button>
      {!clarification && <Button disabled={pending || completed} onClick={() => setConfirming(true)}>Approve design</Button>}
    </div>
    {confirming && <div role="alert" className="rounded-md border p-4 space-y-3">
      <p className="text-sm">Approve this exact proof? This authorizes Printful to use the revised design and resume production when all holds are resolved.</p>
      <div className="flex flex-wrap gap-2"><Button disabled={pending || completed} onClick={() => submit('approve')}>Confirm approval</Button>
        <Button variant="outline" disabled={pending} onClick={() => setConfirming(false)}>Cancel</Button></div>
    </div>}
    {pending && <p role="status" className="text-sm">Sending to Printful…</p>}
    {result && <p role="status" className="text-sm">{result}</p>}
  </div>;
}
