import Link from 'next/link';
import {requireStoreOwner} from '@/lib/auth';
import {createAdminClient} from '@/lib/supabase/admin';
import {customerStatusLabels} from '@/lib/customer-order-status';
import {RefreshStatusButton} from '@/components/dashboard/refresh-status-button';
export default async function StoreOrdersPage(){
 const user=await requireStoreOwner();
 const {data:store}=await createAdminClient().from('stores').select('id').eq('id',user.storeId).eq('owner_id',user.id).single();
 if(!store)return <p>Select a store you own to view orders.</p>;
 const {data:orders,error}=await createAdminClient().from('orders').select('id,created_at,customer_email,order_tracking(status)').eq('store_id',store.id).order('created_at',{ascending:false});
 if(error)throw new Error('Orders could not be loaded');
 return <div className="space-y-5"><header className="flex flex-wrap justify-between gap-4"><div><h1 className="text-2xl font-bold">Orders</h1><p>Order status and updates for your store.</p></div><RefreshStatusButton/></header>
 <div className="space-y-3">{!orders?.length?<p>No orders yet.</p>:orders.map(o=>{const t=o.order_tracking as unknown as {status:string}|null;return <Link key={o.id} href={`/dashboard/store/orders/${o.id}`} className="block rounded-lg border p-4 space-y-1"><strong>{customerStatusLabels[t?.status??'received']}</strong><p>{o.customer_email}</p><p className="text-xs text-muted-foreground">{new Date(o.created_at).toLocaleDateString()} · {o.id}</p><span className="underline text-sm">View status updates</span></Link>})}</div>
 </div>;
}
