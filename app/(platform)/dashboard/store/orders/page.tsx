import {requireStoreOwner} from '@/lib/auth';
import {createAdminClient} from '@/lib/supabase/admin';
import {StoreOrderList} from '@/components/dashboard/store-order-list';
export default async function StoreOrdersPage(){
 const user=await requireStoreOwner();
 const {data:store}=await createAdminClient().from('stores').select('id').eq('id',user.storeId).eq('owner_id',user.id).single();
 if(!store)return <p>Select a store you own to view orders.</p>;
 const {data:orders,error}=await createAdminClient().from('orders').select('id,created_at,customer_email,order_tracking(status)').eq('store_id',store.id).order('created_at',{ascending:false});
 if(error)throw new Error('Orders could not be loaded');
 return <StoreOrderList orders={orders} basePath="/dashboard/store/orders"/>;
}
