import {createAdminClient} from './supabase/admin';
import {getOrder} from './printful';
import {customerShipments,readCustomerShipments} from './customer-shipments';
import {publicOrderStatus} from './customer-order-status';
export async function syncOrderStatuses(limit=20){
 const db=createAdminClient();
 const {data,error}=await db.from('order_tracking').select('order_id,status,revision,shipments,orders!inner(status,printful_order_id,printful_store_id)')
  .not('orders.printful_order_id','is',null).not('status','in','(delivered,canceled,refunded)')
  .order('checked_at',{ascending:true,nullsFirst:true}).limit(limit);
 if(error)throw error;let checked=0;
 for(const row of data??[]){
  const order=row.orders as unknown as {status:string;printful_order_id:number;printful_store_id:string|null};
  try{
   const account=order.printful_store_id??process.env.PRINTFUL_STORE_ID;
   if(!account)throw new Error('Fulfillment account unavailable');
   const supplier=await getOrder(order.printful_order_id,account);
   const status=publicOrderStatus(order.status,supplier,row.status);
   const shipments=customerShipments(supplier.shipments);
   const changed=status!==row.status||JSON.stringify(shipments)!==JSON.stringify(readCustomerShipments(row.shipments));
   const now=new Date().toISOString();
   const {error:saveError}=await db.from('order_tracking').update({status,shipments,revision:row.revision+(changed?1:0),...(changed?{changed_at:now}:{}),checked_at:now,sync_error:false})
    .eq('order_id',row.order_id).eq('revision',row.revision);
   if(saveError)throw saveError;checked++;
  }catch{
   const {error:saveError}=await db.from('order_tracking').update({checked_at:new Date().toISOString(),sync_error:true}).eq('order_id',row.order_id).eq('revision',row.revision);
   if(saveError)throw saveError;
  }
 }
 return {checked};
}
