export function supplierStatusLabel(status: string) {
  const labels: Record<string,string> = {
    pending: 'Waiting for fulfillment', inprocess: 'Being fulfilled', draft: 'Draft — not submitted',
    fulfilled: 'Fulfilled', partial: 'Partially fulfilled', canceled: 'Canceled', failed: 'Failed',
    onhold: 'On hold', outstock: 'outstock (Printful shipment status)', shipped: 'Shipped', delivered: 'Delivered',
  };
  return labels[status] ?? status.replaceAll('_',' ');
}
export function safeExternalUrl(value?: string | null) {
  if (!value) return null;
  try { const url = new URL(value); return ['https:','http:'].includes(url.protocol) ? url.href : null; }
  catch { return null; }
}
export function supplierMoney(value: string | number | null | undefined, currency='USD') {
  if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) return 'Not available';
  try { return new Intl.NumberFormat('en-US',{style:'currency',currency}).format(Number(value)); }
  catch { return `${Number(value).toFixed(2)} ${currency}`; }
}
