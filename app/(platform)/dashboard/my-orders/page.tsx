import Link from 'next/link';
import {requireAuth} from '@/lib/auth';
import {buyerOrders} from '@/lib/buyer-orders';
import {customerStatusLabels} from '@/lib/customer-order-status';
export default async function MyOrdersPage(){
 const user=await requireAuth();const orders=await buyerOrders(user);
 return <div className="max-w-3xl space-y-4"><h1 className="text-2xl font-bold">My orders</h1><p>Orders placed using your verified email address. Guest buyers can also use the private link in their order emails.</p>
 {!orders.length?<p>No orders found for this email address.</p>:orders.map(o=>{
 const t=o.order_tracking as unknown as {status:string}|null;const s=o.stores as unknown as {name:string}|null;
 return <Link key={o.id} href={`/dashboard/my-orders/${o.id}`} className="block border rounded-lg p-4"><strong>{s?.name}</strong><p>{customerStatusLabels[t?.status??'received']}</p><p className="text-xs">{new Date(o.created_at).toLocaleDateString()} · {o.id}</p><span className="underline text-sm">View order details</span></Link>;
 })}</div>;
}
