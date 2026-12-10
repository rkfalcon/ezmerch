import Link from 'next/link';
import {customerStatusLabels} from '@/lib/customer-order-status';
import {RefreshStatusButton} from '@/components/dashboard/refresh-status-button';
type StoreOrderSummary={id:string;created_at:string;customer_email:string;order_tracking:unknown};
export function StoreOrderList({orders,basePath}:{orders:StoreOrderSummary[]|null;basePath:string}){
 return <div className="space-y-5"><header className="flex flex-wrap justify-between gap-4"><div><h1 className="text-2xl font-bold">Orders</h1><p>Order status and updates for your store.</p></div><RefreshStatusButton/></header>
 <div className="space-y-3">{!orders?.length?<p>No orders yet.</p>:orders.map(o=>{const t=o.order_tracking as unknown as {status:string}|null;return <Link key={o.id} href={`${basePath}/${o.id}`} className="block rounded-lg border p-4 space-y-1"><strong>{customerStatusLabels[t?.status??'received']}</strong><p>{o.customer_email}</p><p className="text-xs text-muted-foreground">{new Date(o.created_at).toLocaleDateString()} · {o.id}</p><span className="underline text-sm">View order details</span></Link>})}</div>
 </div>;
}
