import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ownerFeeAllocation} from '../lib/earnings/policy';
test('owner bears actual fees after the margin split, including retained fees after refunds',()=>{
 assert.deepEqual(ownerFeeAllocation(4470,21819,0,663),{gross:4470,fee:663,net:3807,shortfall:0});
 assert.deepEqual(ownerFeeAllocation(4470,21819,21819,663),{gross:0,fee:663,net:0,shortfall:663});
 assert.deepEqual(ownerFeeAllocation(100,1000,0,130),{gross:100,fee:130,net:0,shortfall:30});
 assert.deepEqual(ownerFeeAllocation(1260,3700,1850,137),{gross:630,fee:137,net:493,shortfall:0});
 assert.throws(()=>ownerFeeAllocation(1260,3700,0,NaN));
});

import type Stripe from 'stripe';
import {readFileSync} from 'node:fs';
import {createEarningsFixture} from './helpers/earnings-database';
test('new policy waits for actual fees, transfers net once, and records refund fee shortfall; legacy remains unchanged',async()=>{
 process.env.STRIPE_SECRET_KEY||='sk_test_fixture';
 const {processOwnerEarnings}=await import('../lib/earnings/worker');
 const {pg,db,oid}=await createEarningsFixture();
 try{
  await pg.exec(readFileSync('supabase/migrations/20261210185208_owner_processing_fees.sql','utf8'));
  await pg.exec(`update stores set stripe_account_id='acct_fixture'; select record_owner_earning('${oid}',now(),1200,'owner-margin-70-30-owner-fees-v2'); select record_payout_readiness('acct_fixture',now())`);
  let available=false,refunded=0,creates=0;
  let transfer:{id:string;amount:number;amount_reversed:number}|null=null;
  const stripe={paymentIntents:{retrieve:async()=>({id:'pi_fixture',status:'succeeded',metadata:{},latest_charge:{id:'ch_fixture',paid:true,captured:true,currency:'usd',amount:3700,amount_refunded:refunded,refunded:refunded===3700,disputed:false,balance_transaction:available?{currency:'usd',fee:137}:null}}),update:async()=>({})},accounts:{retrieve:async()=>({id:'acct_fixture',charges_enabled:true,payouts_enabled:true,capabilities:{transfers:'active'}})},refunds:{list:()=>({async *[Symbol.asyncIterator](){yield {amount:refunded,status:'succeeded',balance_transaction:{currency:'usd',fee:0}}}})},transfers:{list:async()=>({data:transfer?[transfer]:[]}),retrieve:async()=>transfer,create:async(p:{amount:number})=>{creates++;transfer={id:'tr_fixture',amount:p.amount,amount_reversed:0};return transfer},createReversal:async(_:string,p:{amount:number})=>{transfer!.amount_reversed+=p.amount}}} as unknown as Stripe;
  const run=()=>processOwnerEarnings(1,db,stripe);
  const wake=()=>pg.exec("update owner_earnings set next_check_at=now(),locked_until='-infinity'");
  const row=async()=>(await pg.query<{owner_cents:number;processing_fee_cents:number|null;processing_fee_shortfall_cents:number;policy_version:string}>('select * from owner_earnings')).rows[0];
  assert.equal((await row()).owner_cents,0);
  await run();assert.equal(creates,0);assert.equal((await row()).processing_fee_cents,null);
  available=true;await wake();await run();assert.equal(creates,1);assert.equal(transfer!.amount,1123);assert.equal((await row()).owner_cents,1123);assert.equal((await row()).processing_fee_cents,137);
  await wake();await run();assert.equal(creates,1);
  // Replayed v1 delivery cannot rewrite an order's recorded policy.
  await pg.exec(`select record_owner_earning('${oid}',now(),1200)`);assert.equal((await row()).policy_version,'owner-margin-70-30-owner-fees-v2');
  refunded=1850;await wake();await run();assert.equal((await row()).owner_cents,493);assert.equal(transfer!.amount_reversed,630);
  refunded=3700;await wake();await run();assert.equal((await row()).owner_cents,0);assert.equal(transfer!.amount_reversed,1123);assert.equal((await row()).processing_fee_shortfall_cents,137);
  await pg.exec('set role authenticated');await assert.rejects(pg.exec(`select record_owner_earning('${oid}',now(),1200,'owner-margin-70-30-owner-fees-v2')`),/permission denied/);
 }finally{await pg.close()}
});
