import {customerStatusLabels} from '@/lib/customer-order-status';
import type {customerOrderView} from '@/lib/customer-orders';
import {RefreshStatusButton} from '@/components/dashboard/refresh-status-button';
export function OrderStatusView({order}:{order:NonNullable<Awaited<ReturnType<typeof customerOrderView>>>}){
 return <div className="max-w-2xl mx-auto space-y-6 py-8 px-4">
  <header><h1 className="text-2xl font-bold">Your order status</h1><p>{order.storeName}</p><p className="text-sm text-muted-foreground break-all">Order {order.id}</p></header>
  <section className="rounded-lg border p-5 space-y-3"><h2 className="text-xl font-semibold">{customerStatusLabels[order.status]??'Order update'}</h2>
   <p className="text-sm">Updated {new Date(order.changedAt).toLocaleString('en-US',{timeZone:'America/New_York'})} ET</p>
   {order.syncUnavailable && <p className="text-sm">The latest update is temporarily unavailable. Showing the last confirmed status.</p>}
   {order.checkedAt && <p className="text-xs text-muted-foreground">Last checked {new Date(order.checkedAt).toLocaleString('en-US',{timeZone:'America/New_York'})} ET</p>}
   <RefreshStatusButton/><p className="text-xs text-muted-foreground">Updates are checked regularly. This page refreshes automatically while open.</p>
  </section>
  <section><h2 className="font-semibold mb-3">Status updates</h2><ol className="space-y-3">{order.history.map(h=><li key={h.revision} className="border-l-2 pl-4"><p>{customerStatusLabels[h.status]??'Order update'}</p><time className="text-xs text-muted-foreground">{new Date(h.created_at).toLocaleString('en-US',{timeZone:'America/New_York'})} ET</time></li>)}</ol></section>
  <p className="text-sm">We’ll email you when the status changes. Questions? <a className="underline" href="mailto:help@verymerch.com">Contact VeryMerch</a>.</p>
 </div>;
}
