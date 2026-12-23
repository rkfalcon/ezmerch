import {customerStatusLabels} from '@/lib/customer-order-status';
import type {customerOrderView} from '@/lib/customer-orders';
import {RefreshStatusButton} from '@/components/dashboard/refresh-status-button';
export function OrderStatusView({order}:{order:NonNullable<Awaited<ReturnType<typeof customerOrderView>>>}){
 return <div className="w-full min-w-0 max-w-3xl mx-auto space-y-6 py-8 px-4">
  <header><h1 className="text-2xl font-bold">Order details</h1><p>{order.storeName}</p><p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">Order # {order.id}</p><p className="mt-2 text-sm">Placed {new Date(order.placedAt).toLocaleString('en-US',{timeZone:'America/New_York'})} ET</p></header>
  <section className="rounded-lg border p-5 space-y-3"><h2 className="text-xl font-semibold">{customerStatusLabels[order.status]??'Order update'}</h2>
   <p className="text-sm">Updated {new Date(order.changedAt).toLocaleString('en-US',{timeZone:'America/New_York'})} ET</p>
   {order.syncUnavailable && <p className="text-sm">The latest update is temporarily unavailable. Showing the last confirmed status.</p>}
   {order.checkedAt && <p className="text-xs text-muted-foreground">Last checked {new Date(order.checkedAt).toLocaleString('en-US',{timeZone:'America/New_York'})} ET</p>}
   <RefreshStatusButton active={!['delivered','canceled','refunded'].includes(order.status)}/><p className="text-xs text-muted-foreground">{['delivered','canceled','refunded'].includes(order.status)?'This order is complete. Refresh if you need the latest details.':'Updates are checked regularly. This page refreshes automatically while open.'}</p>
  </section>
  <section className="rounded-lg border p-5 space-y-4" aria-labelledby="shipping-heading">
   <h2 id="shipping-heading" className="text-lg font-semibold">Package tracking</h2>
   {order.shipments.length===0?<p className="text-sm text-muted-foreground">Tracking details will appear here when available. We’ll email you an update.</p>:<>
    {order.shipments.length>1&&<p className="text-sm">Your order has multiple packages. Each package has its own tracking details.</p>}
    <ul className="space-y-4">{order.shipments.map((shipment,index)=><li key={index} className="space-y-2 border-t pt-4">
     <h3 className="font-medium">Package {index+1} · {shipment.carrier}</h3>
     <p className="text-sm">{shipment.status==='delivered'?'Delivered':shipment.status==='shipped'?'Shipped':'Tracking available — awaiting shipment'}</p>
     {shipment.trackingNumber&&<p className="text-sm [overflow-wrap:anywhere]">Tracking number: <span className="font-mono">{shipment.trackingNumber}</span></p>}
     {shipment.trackingUrl?<a className="inline-block rounded-md border px-3 py-2 text-sm underline" href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer" aria-label={`Track package ${index+1}`}>Track package ↗</a>:<p className="text-sm text-muted-foreground">Carrier tracking link is not available yet.</p>}
    </li>)}</ul>
   </>}
  </section>
  <section className="rounded-lg border p-5 space-y-4" aria-labelledby="order-items-heading">
   <h2 id="order-items-heading" className="text-lg font-semibold">Items ordered</h2>
   <ul className="divide-y">{order.items.map(item=><li key={item.id} className="flex items-start justify-between gap-4 py-4">
    <div className="min-w-0"><h3 className="font-medium">{item.title}</h3><p className="text-sm text-muted-foreground">{[item.color,item.size].filter(Boolean).join(' / ')}</p><p className="mt-1 text-sm">Qty {item.quantity} × {money(item.unitPriceCents)} each</p></div>
    <p className="shrink-0 font-medium tabular-nums">{money(item.lineTotalCents)}</p>
   </li>)}</ul>
   <dl className="space-y-2 border-t pt-4 text-sm">
    {([['Subtotal',order.subtotalCents],['Shipping',order.shippingCents],['Tax',order.taxCents]] as const).map(([label,cents])=><div key={label} className="flex justify-between gap-4"><dt>{label}</dt><dd className="tabular-nums">{money(cents)}</dd></div>)}
    <div className="flex justify-between gap-4 border-t pt-3 text-lg font-semibold"><dt>Order total <span className="text-xs font-normal">USD</span></dt><dd className="tabular-nums">{money(order.totalCents)}</dd></div>
   </dl>
  </section>
  <section><h2 className="font-semibold mb-3">Status updates</h2><ol className="space-y-3">{order.history.map(h=><li key={h.revision} className="border-l-2 pl-4"><p>{h.update_type==='tracking'?'Package tracking updated':customerStatusLabels[h.status]??'Order update'}</p><time className="text-xs text-muted-foreground">{new Date(h.created_at).toLocaleString('en-US',{timeZone:'America/New_York'})} ET</time></li>)}</ol></section>
  <p className="text-sm">We’ll email you when the status changes. Questions? <a className="underline" href="mailto:help@verymerch.com">Contact VeryMerch</a>.</p>
 </div>;
}

function money(cents:number){return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);}
