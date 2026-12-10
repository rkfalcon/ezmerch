import {OwnerOrderEarnings} from '@/components/dashboard/owner-order-earnings';
import {notFound} from 'next/navigation';
import {requireAdmin} from '@/lib/auth';
import {createAdminClient} from '@/lib/supabase/admin';
import {customerOrderView} from '@/lib/customer-orders';
import {OrderStatusView} from '@/components/order-status-view';

export default async function AdminStoreOrderPage({params}:{params:Promise<{storeId:string;orderId:string}>}){
 await requireAdmin();
 const {storeId,orderId}=await params;
 const {data}=await createAdminClient().from('orders').select('id').eq('id',orderId).eq('store_id',storeId).single();
 if(!data)notFound();
 const order=await customerOrderView(data.id);
 if(!order)notFound();
 return <div className="space-y-6"><OwnerOrderEarnings orderId={orderId} admin/><OrderStatusView order={order}/></div>;
}
