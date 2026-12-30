import {requireAdmin} from './auth';
import {createAdminClient} from './supabase/admin';
import type {AdminFinancialOrder} from './admin-financials';
export async function adminFinancialOrders(){
 await requireAdmin();
 const db=createAdminClient();const rows:AdminFinancialOrder[]=[];
 for(let offset=0;;){
  const {data,error}=await db.from('orders').select('id,store_id,created_at,customer_email,status,tax_cents,total_cents,subtotal_cents,platform_fee_cents,order_actual_financials(*),stores(name,slug),order_tracking(status),owner_earnings(policy_version,processing_fee_cents,gross_owner_cents,original_owner_cents,processing_fee_shortfall_cents,owner_cents,status,production_cost_cents,transferred_cents,reversed_cents)')
   .order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+499);
  if(error)throw new Error('Could not load platform financials');
  if(!data?.length)break;
  rows.push(...data as unknown as AdminFinancialOrder[]);offset+=data.length;
 }
 return rows;
}
