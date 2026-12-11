import {readCustomerShipments} from './customer-shipments';
import {createAdminClient} from './supabase/admin';
export async function customerOrderView(orderId:string,db=createAdminClient()) {
 const [{data:order,error},{data:tracking,error:trackingError},{data:history,error:historyError}]=await Promise.all([
  db.from('orders').select('id,created_at,subtotal_cents,shipping_cents,tax_cents,total_cents,stores(name),order_items(id,variant_key,quantity,price_cents,products(title,variants))').eq('id',orderId).single(),
  db.from('order_tracking').select('status:customer_status,changed_at,checked_at,sync_error,shipments').eq('order_id',orderId).single(),
  db.from('order_status_history').select('status,created_at,revision,update_type').eq('order_id',orderId).not('status','in','(on_hold,needs_attention,awaiting_design_approval)').order('revision',{ascending:false}),
 ]);
 if(error||trackingError||historyError||!order||!tracking)return null;
 const store=order.stores as unknown as {name:string}|null;
 const items=order.order_items.map(item=>{
  const product=item.products as unknown as {title:string;variants:unknown}|null;
  let variants=product?.variants;
  if(typeof variants==='string'){try{variants=JSON.parse(variants);}catch{variants=[];}}
  const variant=Array.isArray(variants)?variants.find(v=>String(v.variant_id)===item.variant_key):undefined;
  return {id:item.id,title:product?.title??'Ordered item',color:typeof variant?.color==='string'?variant.color:null,size:typeof variant?.size==='string'?variant.size:null,quantity:item.quantity,unitPriceCents:item.price_cents,lineTotalCents:item.price_cents*item.quantity};
 });
 return {shipments:readCustomerShipments(tracking.shipments),items,subtotalCents:order.subtotal_cents,shippingCents:order.shipping_cents,taxCents:order.tax_cents,totalCents:order.total_cents,id:order.id,storeName:store?.name??'Your store',placedAt:order.created_at,status:tracking.status,changedAt:history?.[0]?.created_at??order.created_at,checkedAt:tracking.checked_at,syncUnavailable:tracking.sync_error,history:history??[]};
}
