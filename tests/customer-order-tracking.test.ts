import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {publicOrderStatus} from '../lib/customer-order-status';
import type {PrintfulOrder} from '../lib/printful-types';

test('customer status mapping never exposes supplier statuses and respects refunds and split shipments',()=>{
 const o={status:'pending',shipments:[]} as unknown as PrintfulOrder;
 assert.equal(publicOrderStatus('fulfilling',o),'preparing');
 assert.equal(publicOrderStatus('refunded',o),'refunded');
 assert.equal(publicOrderStatus('fulfilling',{...o,status:'inprocess'}),'in_production');
 assert.equal(publicOrderStatus('fulfilling',{...o,status:'onhold'}),'on_hold');
 assert.equal(publicOrderStatus('fulfilling',{...o,status:'onhold',needs_approval:true}),'awaiting_design_approval');
 assert.equal(publicOrderStatus('fulfilling',{...o,status:'onhold'},'awaiting_design_approval'),'awaiting_design_approval');
 assert.equal(publicOrderStatus('fulfilling',o,'awaiting_design_approval'),'preparing');
 assert.equal(publicOrderStatus('fulfilling',{...o,status:'future'},'in_production'),'in_production');
 const shipments=[{shipped_at:1,delivered_at:2},{shipped_at:null,delivered_at:null}] as unknown as PrintfulOrder['shipments'];
 assert.equal(publicOrderStatus('fulfilling',{...o,status:'fulfilled',shipments}),'partially_shipped');
 assert.equal(publicOrderStatus('shipped',{...o,status:'fulfilled',shipments:[shipments[0]]}),'delivered');
});

test('tracking projection protects supplier fields and generates private deduplicated status alerts',async()=>{
 const db=new PGlite();const id='2765a27f-0b59-4e56-9a88-85821aa0a79a';
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema private;
 create table auth.users(id int,email text,email_confirmed_at timestamptz);
 create table stores(id int primary key,owner_id int,name text);create table user_roles(user_id int,role text);
 create table orders(id uuid primary key,store_id int,customer_id int,customer_email text,status text,subtotal_cents int,shipping_cents int,tax_cents int,total_cents int,platform_fee_cents int,created_at timestamptz default now(),updated_at timestamptz default now(),tracking_number text,tracking_url text,printful_order_id bigint,printful_store_id text,printful_error text,stripe_payment_intent_id text);
 create table order_items(id int,order_id uuid,product_id int,quantity int,price_cents int,printful_sync_variant_id bigint);
 create table notifications(recipient_id int,store_id int,title text,message text,href text,event_key text);
 create unique index notifications_event on notifications(recipient_id,event_key) where event_key is not null;
 grant select on orders,order_items to authenticated;grant select on orders to service_role;
 insert into auth.users values(1,'buyer@example.com',now()),(2,'admin@example.com',now()),(3,'unverified@example.com',null);
 insert into stores values(1,1,'Test store');insert into user_roles values(2,'admin');
 insert into orders(id,store_id,customer_email,status,printful_order_id,printful_error)values('${id}',1,'buyer@example.com','fulfilling',123,'private supplier failure');
 `);
 await db.exec(readFileSync('supabase/migrations/20261210172420_order_status_emails.sql','utf8'));
 // The production legacy failure trigger is removed by the new unified pipeline.
 await db.exec(`create function private.test_legacy() returns trigger language plpgsql as $$begin return new;end$$;
 create trigger order_fulfillment_problem after update on orders for each row execute function private.test_legacy();`);
 await db.exec(readFileSync('supabase/migrations/20261210173939_customer_order_tracking.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20261210180032_customer_package_tracking.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20261211161209_admin_design_approval_holds.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20261211162401_private_admin_design_review.sql','utf8'));
 assert.equal((await db.query('select * from order_status_emails')).rows.length,0,'backfill must not send old-order emails');
 const token=(await db.query<{token:string}>('select token from order_tracking')).rows[0].token;assert.notEqual(token,id);
 await db.exec(`update order_tracking set status='in_production',revision=revision+1 where order_id='${id}';`);
 let emails=(await db.query<{email_payload:{text:string};event_key:string}>('select * from order_status_emails')).rows;
 assert.equal(emails.length,2);assert.ok(emails.every(e=>e.email_payload.text.includes('/track/'+token)&&!e.email_payload.text.includes('Printful')));
 assert.equal((await db.query('select * from notifications')).rows.length,2);
 await db.exec(`select enqueue_order_status_emails('${id}','in_production');update order_tracking set checked_at=now() where order_id='${id}';`);
 assert.equal((await db.query('select * from order_status_emails')).rows.length,2);
 await db.exec(`update orders set status='fulfillment_failed' where id='${id}';update orders set status='fulfilling' where id='${id}';`);
 emails=(await db.query<{email_payload:{text:string};event_key:string}>("select * from order_status_emails where kind='preparing'")).rows;
 assert.ok(emails.every(e=>!e.email_payload.text.includes('resolved')));
 await db.exec(`update order_tracking set status='awaiting_design_approval',revision=revision+1 where order_id='${id}';`);
 const internal=(await db.query<{recipient_email:string;email_payload:{text:string}}>("select * from order_status_emails where kind in ('needs_attention','awaiting_design_approval')")).rows;
 assert.equal((await db.query<{customer_status:string}>('select customer_status from order_tracking')).rows[0].customer_status,'preparing');
 assert.equal(internal.length,2);assert.ok(internal.every(e=>e.recipient_email==='admin@example.com'&&e.email_payload.text.includes('/dashboard/admin/orders/')));
 assert.equal((await db.query("select * from notifications where title='Awaiting design approval' and recipient_id<>2")).rows.length,0);
 await db.exec(`select enqueue_order_status_emails('${id}','awaiting_design_approval');`);
 assert.equal((await db.query("select * from order_status_emails where kind='awaiting_design_approval'")).rows.length,1);
 // A shipping transition and later tracking update both reach every distinct recipient.
 await db.exec(`update order_tracking set status='shipped',revision=revision+1 where order_id='${id}';`);
 const packages=[{carrier:'UPS',trackingNumber:'1ZTEST',trackingUrl:'https://www.ups.com/track?tracknum=1ZTEST',status:'shipped'},{carrier:'USPS',trackingNumber:'940TEST',trackingUrl:'https://tools.usps.com/go/TrackConfirmAction?tLabels=940TEST',status:'tracking_available'}];
 await db.query('update order_tracking set shipments=$1::jsonb,revision=revision+1 where order_id=$2',[JSON.stringify(packages),id]);
 const trackingEmails=(await db.query<{email_payload:{text:string;subject:string}}>("select email_payload from order_status_emails where email_payload->>'subject' like 'Package tracking updated%' ")).rows;
 assert.equal(trackingEmails.length,2,'owner/buyer same email receives one copy, plus admin');
 for(const email of trackingEmails){assert.match(email.email_payload.text,/1ZTEST/);assert.match(email.email_payload.text,/940TEST/);assert.match(email.email_payload.text,/Track package: https:\/\/www.ups.com/);assert.match(email.email_payload.text,/awaiting shipment/);assert.doesNotMatch(email.email_payload.text,/Printful/);}
 const emailCount=(await db.query('select * from order_status_emails')).rows.length;
 await db.query('update order_tracking set shipments=$1::jsonb,checked_at=now() where order_id=$2',[JSON.stringify(packages),id]);
 assert.equal((await db.query('select * from order_status_emails')).rows.length,emailCount,'unchanged poll does not email again');
 assert.equal((await db.query("select * from order_status_history where update_type='tracking'")).rows.length,1);
 await db.exec(`update orders set status='refunded' where id='${id}';select * from claim_order_status_email();`);
 assert.equal((await db.query("select * from order_status_emails where email_status='pending' and kind<>'refunded'")).rows.length,0);
 await db.exec(`update orders set status='fulfilling' where id='${id}';`);
 await db.exec(`insert into order_design_proofs(order_id,printful_store_id,supplier_sheet_id,confirm_hash,version,status,preview) values('${id}','store',12,'secret-hash','v1','waiting_for_action','{}');`);
 assert.equal((await db.query("select * from order_status_emails where kind='design_proof' and recipient_email<>'admin@example.com'")).rows.length,0);
 assert.equal((await db.query("select * from order_status_emails where kind='design_proof'")).rows.length,1);
 await db.exec("update order_design_proofs set checked_at=now(),version='v1'; update order_design_proofs set version='v2';");
 assert.equal((await db.query("select * from order_status_emails where kind='design_proof'")).rows.length,2,'new revision alerts even without order status change');
 await db.exec("update order_design_proofs set status='changes_requested',version='v3';");
 assert.equal((await db.query("select * from order_status_emails where kind='design_proof'")).rows.length,2,'requesting changes does not claim a new proof is ready');
 await db.exec("select * from claim_order_status_email();");
 assert.equal((await db.query("select * from order_status_emails where kind='design_proof' and email_status='skipped'")).rows.length,0,'proof alerts survive unchanged tracking revisions');
 await db.exec('set role authenticated');
 await db.query('select id,status from orders');
 await assert.rejects(db.query('select printful_order_id from orders'),/permission denied/);
 await assert.rejects(db.query('select printful_error from orders'),/permission denied/);
 await assert.rejects(db.query('select stripe_payment_intent_id from orders'),/permission denied/);
 await assert.rejects(db.query('select printful_sync_variant_id from order_items'),/permission denied/);
 await assert.rejects(db.query('select * from order_tracking'),/permission denied/);
 await assert.rejects(db.query('select * from order_design_proofs'),/permission denied/);
 await assert.rejects(db.query(`select enqueue_order_status_emails('${id}','preparing')`),/permission denied/);
 await db.exec('reset role;set role service_role');
 await db.query(`select enqueue_order_status_emails('${id}','preparing')`);
 }finally{await db.close()}
});

test('buyer access requires a verified email and treats wildcard characters literally',async()=>{
 const {buyerOrders}=await import('../lib/buyer-orders');
 const filters:string[]=[];
 const query={select(){return query},ilike(_column:string,value:string){filters.push(value);return query},order:async()=>({data:[],error:null})};
 const db={from(){return query}} as unknown as Parameters<typeof buyerOrders>[1];
 const user={id:'buyer',email:'buyer%_@example.com',email_confirmed_at:undefined} as unknown as Parameters<typeof buyerOrders>[0];
 assert.deepEqual(await buyerOrders(user,db),[]);assert.equal(filters.length,0);
 await buyerOrders({...user,email_confirmed_at:'2026-12-10'},db);
 assert.deepEqual(filters,['buyer\\%\\_@example.com']);
});

test('customer receipt uses purchased prices and excludes supplier data',async()=>{
 const {customerOrderView}=await import('../lib/customer-orders');
 const rows:Record<string,unknown>={orders:{id:'order',created_at:'2026-12-10',subtotal_cents:7000,shipping_cents:500,tax_cents:0,total_cents:7500,stores:{name:'Store'},printful_order_id:999,order_items:[{id:'item',variant_key:'42',quantity:2,price_cents:3500,products:{title:'Quarter zip',variants:[{variant_id:42,color:'Navy',size:'L',retail_price:'99.00',sync_variant_id:777}]}}]},order_tracking:{status:'preparing',changed_at:'2026-12-10',checked_at:null,sync_error:false},order_status_history:[]};
 const db={from(table:string){const result={data:rows[table],error:null};const q={select(){return q},eq(){return q},not(){return q},single:async()=>result,order:async()=>result};return q}} as unknown as Parameters<typeof customerOrderView>[1];
 const view=await customerOrderView('order',db);
 assert.equal(view?.items[0].unitPriceCents,3500);
 assert.equal(view?.items[0].lineTotalCents,7000);
 assert.equal(view?.items[0].color,'Navy');assert.equal(view?.items[0].size,'L');
 assert.equal(view?.totalCents,7500);
 assert.doesNotMatch(JSON.stringify(view),/printful|sync_variant|retail_price/);
});
