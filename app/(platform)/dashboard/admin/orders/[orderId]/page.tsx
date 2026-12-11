import { AdminDesignProofs } from '@/components/dashboard/admin-design-proofs';
import { customerStatusLabels, publicOrderStatus } from '@/lib/customer-order-status';
import { createAdminClient } from "@/lib/supabase/admin";
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { getOrder } from '@/lib/printful';
import type { PrintfulOrder } from '@/lib/printful-types';
import { supplierStatusLabel, supplierMoney, safeExternalUrl } from '@/lib/order-display';
import { RefreshOrderButton } from '@/components/dashboard/refresh-order-button';
import {AdminOrderActualProfit} from '@/components/dashboard/admin-order-actual-profit';

export const dynamic='force-dynamic';
const date=(seconds?: number | null)=>seconds ? new Date(seconds*1000).toLocaleString('en-US',{timeZone:'America/New_York'})+' ET' : 'Not yet';
const money=(cents:number)=>supplierMoney(cents/100);

export default async function AdminOrderPage({params}:{params:Promise<{orderId:string}>}) {
  await requireAdmin();
  const {orderId}=await params;
  if(!/^[0-9a-f-]{36}$/i.test(orderId)) notFound();
  const {data:order,error}=await createAdminClient().from('orders').select('*,stores(name),order_tracking(status),order_items(*,products(title))').eq('id',orderId).single();
  if(error || !order) notFound();
  let supplier:PrintfulOrder|null=null;
  let supplierError:string|null=null;
  if(order.printful_order_id) {
    const account=order.printful_store_id ?? process.env.PRINTFUL_STORE_ID;
    if(!account) supplierError='The fulfillment account for this order is unavailable.';
    else try { supplier=await getOrder(order.printful_order_id,account); }
    catch { supplierError='Printful could not be reached. Refresh to try again. The order has not been changed.'; }
  }
  const status=supplier?publicOrderStatus(order.status,supplier,order.order_tracking?.status):order.order_tracking?.status;
  const designApproval=status==='awaiting_design_approval';
  const checkedAt=new Date().toLocaleString('en-US',{timeZone:'America/New_York'});
  const dashboardUrl=safeExternalUrl(supplier?.dashboard_url);
  const costs=supplier?.costs;
  const currency=String(costs?.currency ?? 'USD');
  const recipient=supplier?.recipient ?? order.shipping_address;
  const section='rounded-lg border p-5 space-y-3 min-w-0';
  return <div className="space-y-6 max-w-6xl">
    <Link href="/dashboard/admin/orders" className="underline text-sm">← All orders</Link>
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><h1 className="text-2xl font-bold">Order details</h1><p>{order.stores?.name}</p><p className="text-xs text-muted-foreground break-all">VeryMerch order {order.id}</p></div>
      <RefreshOrderButton />
    </header>
    <AdminOrderActualProfit orderId={order.id}/>
    <AdminDesignProofs orderId={order.id}/>
    <div className="grid gap-4 md:grid-cols-2">
      <section className={section}><h2 className="font-semibold">VeryMerch order</h2>
        <p>Status: <strong>{customerStatusLabels[status]??order.status.replaceAll('_',' ')}</strong></p>
        <p className="break-all">Customer: {order.customer_email}</p>
        <p>Placed: {new Date(order.created_at).toLocaleString('en-US',{timeZone:'America/New_York'})} ET</p>
        <p>Customer total: <strong>{money(order.total_cents)}</strong></p>
        <p className="text-sm">Items {money(order.subtotal_cents)} · Shipping {money(order.shipping_cents)} · Tax {money(order.tax_cents)}</p>
        {order.printful_error && <p className="text-destructive break-words">Recorded fulfillment issue: {order.printful_error}</p>}
      </section>
      <section className={section}><h2 className="font-semibold">Printful fulfillment</h2>
        <p>Printful order: <strong>{order.printful_order_id ?? 'Not submitted'}</strong></p>
        {supplier && <>
          <p>Status: <strong>{designApproval?'Awaiting design approval':supplierStatusLabel(supplier.status)}</strong> <span className="text-xs text-muted-foreground">({supplier.status})</span></p>
          <p className="text-xs text-muted-foreground">Live check: {checkedAt} ET · Updated by Printful: {date(supplier.updated)}</p>
          {supplier.error && <p className="text-destructive">{supplier.error}</p>}
          {designApproval && <p className="text-destructive">Admin action required: review the design proofs below or check Printful for other issues. Only admins receive alerts about this issue.</p>}
          {supplier.not_synced && <p className="text-destructive">Printful reports unsynced items.</p>}
          {dashboardUrl && <a className="underline" href={dashboardUrl} target="_blank" rel="noopener noreferrer">Open this order in Printful ↗</a>}
        </>}
        {supplierError && <p role="alert" className="text-destructive">{supplierError}</p>}
        {!order.printful_order_id && <p className="text-sm text-muted-foreground">No Printful order is linked yet.</p>}
        <p className="text-xs text-muted-foreground">Opening this page or refreshing reads Printful directly. It does not change the order.</p>
      </section>
    </div>
    <section className={section}><h2 className="font-semibold">Items and variants</h2>
      <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr className="border-b"><th className="py-2">Item / color / size</th><th>Quantity</th><th>Supplier status</th></tr></thead><tbody>
        {supplier ? supplier.items.map(item=><tr key={item.id} className="border-b last:border-0"><td className="py-3 pr-4">{item.name}<p className="text-xs text-muted-foreground">Printful item {item.id} · Variant {item.sync_variant_id}</p></td><td>{item.quantity}</td><td>{item.discontinued?'Discontinued':item.out_of_stock?'Out of stock':'No stock issue reported'}</td></tr>) :
          order.order_items.map((item:{id:string;quantity:number;variant_key:string;products:{title:string}|null})=><tr key={item.id} className="border-b"><td className="py-3">{item.products?.title ?? 'Product'} · Variant {item.variant_key}</td><td>{item.quantity}</td><td>Live status unavailable</td></tr>)}
      </tbody></table></div>
    </section>
    <section className={section}><h2 className="font-semibold">Shipments and tracking</h2>
      {!supplier?.shipments?.length && <p>{supplier?'Printful has not created a shipment yet. Tracking will appear here when available.':'Refresh Printful to check shipment details.'}</p>}
      {supplier?.shipments?.map(shipment=>{
        const tracking=safeExternalUrl(shipment.tracking_url);
        return <div key={shipment.id} className="border rounded-md p-4 space-y-2">
          <h3 className="font-medium">Shipment {shipment.id}{shipment.reshipment?' · Reshipment':''}</h3>
          <p>Status: {shipment.status ? supplierStatusLabel(shipment.status) : 'Not provided'}</p>
          {shipment.status==='outstock' && <p className="text-sm text-amber-800">Printful reports “outstock” for this shipment. This is separate from the item stock flags above; review Printful for further details.</p>}
          <p>{shipment.carrier} · {shipment.service}</p>
          <p>Shipped: {date(shipment.shipped_at)} · Delivered: {date(shipment.delivered_at)}</p>
          <p>Tracking number: {shipment.tracking_number || 'Not assigned yet'}</p>
          {tracking && <a className="underline" href={tracking} target="_blank" rel="noopener noreferrer">View tracking ↗</a>}
          {shipment.items?.map(item=><p key={item.item_id} className="text-sm">{supplier.items.find(i=>i.id===item.item_id)?.name ?? `Item ${item.item_id}`} × {item.quantity}{item.picked!==undefined?` · Picked ${item.picked}`:''}{item.printed!==undefined?` · Printed ${item.printed}`:''}</p>)}
        </div>;
      })}
    </section>
    <div className="grid gap-4 md:grid-cols-2">
      <section className={section}><h2 className="font-semibold">Printful costs</h2>
        {costs ? <><dl className="space-y-2">{Object.entries(costs).filter(([key])=>key!=='currency').map(([key,value])=><div key={key} className="flex justify-between gap-3"><dt className="capitalize">{key.replaceAll('_',' ')}</dt><dd>{supplierMoney(value,currency)}</dd></div>)}</dl><p className="text-xs text-muted-foreground">Amounts reported by Printful, separate from the customer’s payment and owner earnings.</p></> : <p>Supplier costs unavailable.</p>}
      </section>
      <section className={section}><h2 className="font-semibold">Shipping address</h2>
        {recipient && <address className="not-italic">{recipient.name}<br/>{recipient.address1}<br/>{recipient.address2 && <>{recipient.address2}<br/></>}{recipient.city}, {recipient.state_code} {recipient.zip}<br/>{recipient.country_code}</address>}
      </section>
    </div>

  </div>;
}
