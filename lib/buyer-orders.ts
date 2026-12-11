import {createAdminClient} from './supabase/admin';
import type {User} from '@supabase/supabase-js';
export async function buyerOrders(user:User, db?:ReturnType<typeof createAdminClient>){
 if(!user.email_confirmed_at||!user.email)return [];
 const email=user.email.replace(/[\\%_]/g,'\\$&');
 const {data,error}=await (db??createAdminClient()).from('orders').select('id,created_at,stores(name),order_tracking(status:customer_status)').ilike('customer_email',email).order('created_at',{ascending:false});
 if(error)throw new Error('Orders could not be loaded');return data??[];
}
