import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {actualNetProfit,dollarsToCents,type ActualOrderFinancials} from '../lib/actual-order-financials';
const actual={printful_total_cents:15434,stripe_net_cents:21156,stripe_fee_cents:663,tax_liability_cents:0,printful_error:null,stripe_error:null} as ActualOrderFinancials;
test('net profit includes full supplier costs, actual Stripe fees and owner obligations once',()=>{
 assert.equal(actualNetProfit(actual,4470,4470),1252);
 assert.equal(actualNetProfit({...actual,tax_liability_cents:100},4470,0),1152);
 assert.equal(actualNetProfit({...actual,stripe_net_cents:-663},0,0),-16097,'refunds retain supplier losses and processing fees');
 assert.equal(actualNetProfit({...actual,stripe_net_cents:-663},0,4470),-20567,'unreversed owner transfer remains an expense');
});
test('unknown or stale fees never become zero and monetary parsing rejects bad amounts',()=>{
 assert.equal(actualNetProfit({...actual,stripe_fee_cents:null,stripe_net_cents:null},4470,0),null);
 assert.equal(actualNetProfit({...actual,printful_error:'Unavailable'},4470,0),null);
 assert.equal(actualNetProfit(undefined,0,0),null);
 assert.equal(dollarsToCents('154.34'),15434);assert.equal(dollarsToCents('0.00'),0);
 for(const v of [null,undefined,'','NaN','-1','1.234','12USD',Infinity])assert.equal(dollarsToCents(v),null);
});
test('actual financial records are private and initialized for old and new orders',async()=>{
 const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema private;create table public.orders(id uuid primary key);insert into orders values('00000000-0000-0000-0000-000000000001');`);
 await db.exec(readFileSync('supabase/migrations/20261210183838_actual_order_financials.sql','utf8'));
 await db.exec(`insert into orders values('00000000-0000-0000-0000-000000000002')`);
 assert.equal((await db.query('select * from order_actual_financials')).rows.length,2);
 await db.exec('set role authenticated');await assert.rejects(db.query('select * from order_actual_financials'),/permission denied/);
 await assert.rejects(db.query('select private.initialize_order_actual_financials()'),/permission denied/);
 }finally{await db.close()}
});
test('financial sync uses provider fees and full refund iteration; unavailable data is flagged',async()=>{
 process.env.STRIPE_SECRET_KEY??='sk_test_unit_test_placeholder';
 const {syncActualFinancials}=await import('../lib/actual-financial-sync');
 const saved:Record<string,unknown>[]=[];
 const query={select(){return query},order(){return query},async limit(){return {data:[{order_id:'o',orders:{stripe_payment_intent_id:'pi_test',printful_order_id:1,printful_store_id:'s',tax_cents:0}}],error:null}},update(p:Record<string,unknown>){saved.push(p);return {eq:async()=>({error:null})}}};
 const transaction={amount:21819,net:21156,fee:663,currency:'usd'};
 const client={paymentIntents:{retrieve:async()=>({latest_charge:{id:'ch',paid:true,captured:true,currency:'usd',amount:21819,amount_refunded:1000,livemode:true,balance_transaction:transaction}})},refunds:{async *list(){yield {status:'succeeded',amount:1000,balance_transaction:{amount:-1000,fee:0,net:-1000,currency:'usd'}}}},disputes:{list:async()=>({data:[]})}};
 const deps={db:{from:()=>query},client,supplier:async()=>({status:'pending',costs:{currency:'USD',total:'154.34',digitization:'6.50'}})} as unknown as NonNullable<Parameters<typeof syncActualFinancials>[1]>;
 await syncActualFinancials(1,deps);assert.equal(saved[0].stripe_fee_cents,663);assert.equal(saved[0].stripe_net_cents,20156);assert.equal(saved[0].printful_total_cents,15434);assert.equal(saved[0].stripe_error,null);
 client.paymentIntents.retrieve=async()=>{throw new Error('Provider error with secrets')};
 await syncActualFinancials(1,deps);assert.equal(saved[1].stripe_error,'Stripe fees could not be refreshed.');assert.equal(saved[1].stripe_fee_cents,undefined);
});
