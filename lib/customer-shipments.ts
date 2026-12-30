import type {PrintfulShipment} from './printful-types';

export interface CustomerShipment {
 carrier: string;
 trackingNumber: string | null;
 trackingUrl: string | null;
 status: 'tracking_available' | 'shipped' | 'delivered';
}

// Never expose supplier dashboard links or executable URLs in customer pages/emails.
export function safeTrackingUrl(value: unknown): string | null {
 if(typeof value!=='string')return null;
 try {
  const url=new URL(value);
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)return null;
  if(/(^|\.)printful\.(com|io)$/i.test(url.hostname))return null;
  return url.href;
 }catch{return null;}
}

export function customerShipments(shipments: PrintfulShipment[] = []): CustomerShipment[] {
 return [...shipments].sort((a,b)=>a.id-b.id)
  .filter(s=>s.shipped_at||s.delivered_at||s.tracking_number?.trim()||safeTrackingUrl(s.tracking_url))
  .map(s=>({carrier:s.carrier?.trim()||'Carrier',trackingNumber:s.tracking_number?.trim()||null,
   trackingUrl:safeTrackingUrl(s.tracking_url),
   status:s.delivered_at?'delivered':s.shipped_at?'shipped':'tracking_available'}));
}

// Explicit allowlist at the customer boundary, even though the stored projection is sanitized.
export function readCustomerShipments(value: unknown): CustomerShipment[] {
 if(!Array.isArray(value))return [];
 return value.filter(s=>s&&typeof s==='object').map(s=>({
  carrier:typeof s.carrier==='string'?s.carrier:'Carrier',
  trackingNumber:typeof s.trackingNumber==='string'?s.trackingNumber:null,
  trackingUrl:safeTrackingUrl(s.trackingUrl),
  status:s.status==='delivered'?'delivered':s.status==='shipped'?'shipped':'tracking_available',
 }));
}
