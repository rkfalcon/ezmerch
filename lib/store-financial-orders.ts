import {createAdminClient} from './supabase/admin';
import type {StoreFinancialOrder} from './store-financials';
// Call only after the page has authorized admin access or ownership of this store.
export async function storeFinancialOrders(storeId:string,db=createAdminClient()){
 const rows:StoreFinancialOrder[]=[];
 for(let offset=0;;){
  const {data,error}=await db.from('orders').select('id,created_at,customer_email,status,total_cents,subtotal_cents,platform_fee_cents,order_tracking(status:customer_status),owner_earnings(policy_version,processing_fee_cents,gross_owner_cents,original_owner_cents,processing_fee_shortfall_cents,owner_cents,status,transferred_cents,reversed_cents)')
   .eq('store_id',storeId).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+499);
  if(error)throw new Error('Could not load store sales and earnings');
  if(!data?.length)break;
  rows.push(...data as unknown as StoreFinancialOrder[]);offset+=data.length;
 }
 return rows;
}
