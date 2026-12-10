import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

test('order emails cover guests, owner/admin deduplication, recovery, tracking, replay and private access',async()=>{
 const db=new PGlite();
 const id='2765a27f-0b59-4e56-9a88-85821aa0a79a';
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
   create schema auth; create schema private;
   create table auth.users(id int primary key,email text);
   create table public.user_roles(user_id int,role text);
   create table public.stores(id int primary key,owner_id int,name text);
   create table public.orders(id uuid primary key,store_id int,status text,customer_email text,tracking_number text,tracking_url text);
   grant select on orders to service_role;
   insert into auth.users values(1,'OWNER@example.com'),(2,'admin@example.com');
   insert into user_roles values(2,'admin');
   insert into stores values(1,1,'Sunday Sauce'),(2,1,'Other Store');
   insert into orders(id,store_id,status,customer_email) values('${id}',1,'paid',' owner@example.com ');
  `);
  await db.exec(readFileSync('supabase/migrations/20261210172420_order_status_emails.sql','utf8'));
  await db.exec(`update orders set status='fulfilling' where id='${id}'`);
  let rows=(await db.query<{recipient_email:string;email_payload:{text:string}}>('select * from order_status_emails order by recipient_email')).rows;
  assert.equal(rows.length,2);assert.equal(rows[1].recipient_email,'owner@example.com');
  assert.match(rows[1].email_payload.text,/accepted for fulfillment/);
  await db.exec(`update orders set status='fulfilling' where id='${id}'; select enqueue_order_status_emails('${id}','fulfilling');`);
  assert.equal((await db.query('select * from order_status_emails')).rows.length,2);
  await db.exec(`update orders set status='fulfillment_failed' where id='${id}'; select * from claim_order_status_email();`);
  assert.equal((await db.query("select * from order_status_emails where email_status='skipped'")).rows.length,2);
  await db.exec(`update orders set status='fulfilling' where id='${id}'`);
  rows=(await db.query<{recipient_email:string;email_payload:{text:string}}>("select * from order_status_emails where kind='recovered'")).rows;
  assert.equal(rows.length,2);assert.match(rows[0].email_payload.text,/earlier fulfillment issue has been resolved/);
  await db.exec(`update orders set status='shipped',tracking_number='TRACK-1',tracking_url='https://carrier.example/1' where id='${id}';
   update orders set status='shipped',tracking_number='TRACK-1' where id='${id}';`);
  rows=(await db.query<{recipient_email:string;email_payload:{text:string}}>("select * from order_status_emails where kind='shipped'")).rows;
  assert.equal(rows.length,2);assert.match(rows[0].email_payload.text,/TRACK-1/);
  assert.match(rows[0].email_payload.text,/Items may ship separately/);
  await db.exec(`update orders set tracking_number='TRACK-2',tracking_url='https://carrier.example/2' where id='${id}'`);
  assert.equal((await db.query("select * from order_status_emails where kind='shipped'")).rows.length,4);
  await db.exec(`insert into orders(id,store_id,status,customer_email) values('00000000-0000-0000-0000-000000000002',2,'paid','guest@example.com');
   update orders set status='fulfilling' where store_id=2;`);
  rows=(await db.query<{recipient_email:string;email_payload:{text:string}}>("select * from order_status_emails where order_id='00000000-0000-0000-0000-000000000002'")).rows;
  assert.equal(rows.length,3);assert.ok(rows.some(r=>r.recipient_email==='guest@example.com'&&!r.email_payload.text.includes('/dashboard')));
  await db.exec('set role service_role');
  await db.query(`select enqueue_order_status_emails('${id}','shipped')`);
  const claimed=(await db.query<{id:string}>('select * from claim_order_status_email()')).rows;
  assert.equal(claimed.length,1);
  assert.equal((await db.query('select * from claim_order_status_email($1)',[claimed[0].id])).rows.length,0);
  await db.exec(`reset role; update order_status_emails set created_at=now()-interval '25 hours',available_at=now()-interval '1 minute' where email_status='pending';
   select * from claim_order_status_email();`);
  assert.equal((await db.query("select * from order_status_emails where email_status='pending'")).rows.length,0);
  for(const role of ['anon','authenticated']){
   await db.exec(`set role ${role}`);
   await assert.rejects(db.query('select * from order_status_emails'),/permission denied/);
   await assert.rejects(db.query(`select enqueue_order_status_emails('${id}','shipped')`),/permission denied/);
   await assert.rejects(db.query('select * from claim_order_status_email()'),/permission denied/);
   await db.exec('reset role');
  }
 }finally{await db.close()}
});

test('order email worker rejects unauthenticated requests',async()=>{
 const {GET}=await import('../app/api/cron/order-emails/route');
 const previous=process.env.CRON_SECRET;
 try {
  delete process.env.CRON_SECRET;
  assert.equal((await GET(new Request('https://example.com/api/cron/order-emails'))).status,401);
  process.env.CRON_SECRET='test-only';
  assert.equal((await GET(new Request('https://example.com/api/cron/order-emails',{headers:{authorization:'Bearer wrong'}}))).status,401);
 }finally{if(previous===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=previous}
});
