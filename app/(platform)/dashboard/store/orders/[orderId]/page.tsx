import {OwnerOrderEarnings} from '@/components/dashboard/owner-order-earnings';
import {notFound} from 'next/navigation';
import {requireStoreOwner} from '@/lib/auth';
import {createAdminClient} from '@/lib/supabase/admin';
import {customerOrderView} from '@/lib/customer-orders';
import {OrderStatusView} from '@/components/order-status-view';
export default async function OwnerOrderPage({params}:{params:Promise<{orderId:string}>}){
 const user=await requireStoreOwner();const {orderId}=await params;
 const {data}=await createAdminClient().from('orders').select('id,stores!inner(owner_id)').eq('id',orderId).eq('stores.owner_id',user.id).single();
 if(!data)notFound();const order=await customerOrderView(data.id);if(!order)notFound();return <div className="space-y-6"><OwnerOrderEarnings orderId={orderId}/><OrderStatusView order={order}/></div>;
}
