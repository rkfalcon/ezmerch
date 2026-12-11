import {notFound} from 'next/navigation';
import {createAdminClient} from '@/lib/supabase/admin';
import {customerOrderView} from '@/lib/customer-orders';
import {OrderStatusView} from '@/components/order-status-view';
export const dynamic='force-dynamic';
export const metadata={title:'Order status | VeryMerch',robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function TrackingPage({params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(token))notFound();
 const {data}=await createAdminClient().from('order_tracking').select('order_id').eq('token',token).single();
 if(!data)notFound();const order=await customerOrderView(data.order_id);if(!order)notFound();
 return <OrderStatusView order={order}/>;
}
