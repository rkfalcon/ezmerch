import {createAdminClient} from './supabase/admin';
export async function customerOrderView(orderId:string) {
 const db=createAdminClient();
 const [{data:order,error},{data:tracking,error:trackingError},{data:history,error:historyError}]=await Promise.all([
  db.from('orders').select('id,created_at,stores(name)').eq('id',orderId).single(),
  db.from('order_tracking').select('status,changed_at,checked_at,sync_error').eq('order_id',orderId).single(),
  db.from('order_status_history').select('status,created_at,revision').eq('order_id',orderId).order('revision',{ascending:false}),
 ]);
 if(error||trackingError||historyError||!order||!tracking)return null;
 const store=order.stores as unknown as {name:string}|null;
 return {id:order.id,storeName:store?.name??'Your store',placedAt:order.created_at,status:tracking.status,changedAt:tracking.changed_at,checkedAt:tracking.checked_at,syncUnavailable:tracking.sync_error,history:history??[]};
}
