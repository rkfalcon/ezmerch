import {storeFinancialOrders} from '@/lib/store-financial-orders';
import {requireStoreOwner} from '@/lib/auth';
import {createAdminClient} from '@/lib/supabase/admin';
import {StoreOrderList} from '@/components/dashboard/store-order-list';
export default async function StoreOrdersPage(){
 const user=await requireStoreOwner();
 const {data:store}=await createAdminClient().from('stores').select('id').eq('id',user.storeId).eq('owner_id',user.id).single();
 if(!store)return <p>Select a store you own to view orders.</p>;
 const orders=await storeFinancialOrders(store.id);
 return <StoreOrderList orders={orders} basePath="/dashboard/store/orders"/>;
}
