import test from 'node:test';
import assert from 'node:assert/strict';
import {createOrder,confirmOrder,getOrderByExternalId,getOrder} from '../lib/printful';
import {POST as webhook} from '../app/api/webhooks/printful/route';
test('order creation and confirmation both keep the payment account',async()=>{
 const oldFetch=globalThis.fetch;const oldEnv={...process.env};
 Object.assign(process.env,{PRINTFUL_STORE_ID:'1',PRINTFUL_API_TOKEN:'old',PRINTFUL_NEXT_STORE_ID:'2',PRINTFUL_NEXT_API_TOKEN:'new',PRINTFUL_CONNECTION_SWITCH:'true'});
 const calls:{token:string|null;store:string|null}[]=[];
 globalThis.fetch=async(_url,init)=>{const h=new Headers(init?.headers);calls.push({token:h.get('Authorization'),store:h.get('X-PF-Store-Id')});return Response.json({result:{id:5}});};
 try{
 await createOrder({external_id:'test',recipient:{name:'Test',address1:'Test',city:'Test',state_code:'NY',country_code:'US',zip:'10001'},items:[{sync_variant_id:10,quantity:1}]},'1');
 await confirmOrder(5,'1');
 assert.deepEqual(calls,[{token:'Bearer old',store:'1'},{token:'Bearer old',store:'1'}]);
 }finally{globalThis.fetch=oldFetch;process.env=oldEnv;}
});
test('order webhook rejects missing secrets and unknown account IDs',async()=>{
 const oldEnv={...process.env};Object.assign(process.env,{PRINTFUL_ORDER_WEBHOOK_SECRET:'secret',PRINTFUL_STORE_ID:'1',PRINTFUL_NEXT_STORE_ID:'2'});
 try{
 assert.equal((await webhook(new Request('https://example.com/api',{method:'POST',body:'{}'}))).status,401);
 assert.equal((await webhook(new Request('https://example.com/api?token=secret',{method:'POST',body:JSON.stringify({store:3})}))).status,401);
 }finally{process.env=oldEnv;}
});
test('UUID order references fit Printful’s 32-character limit without losing identity',async()=>{
 const oldFetch=globalThis.fetch;const oldEnv={...process.env};
 Object.assign(process.env,{PRINTFUL_STORE_ID:'1',PRINTFUL_API_TOKEN:'old',PRINTFUL_CONNECTION_SWITCH:'false'});
 const ids:string[]=[];
 globalThis.fetch=async(_url,init)=>{const body=JSON.parse(String(init?.body));ids.push(body.external_id);assert.ok(body.external_id.length<=32,'Printful rejects external IDs longer than 32 characters');return Response.json({result:{id:5}})};
 try {
   for(const external_id of ['2765a27f-0b59-4e56-9a88-85821aa0a79a','2765a27f-0b59-4e56-9a88-85821aa0a79b','legacy-id']){
     await createOrder({external_id,recipient:{name:'Test',address1:'Test',city:'Test',state_code:'NY',country_code:'US',zip:'10001'},items:[{sync_variant_id:10,quantity:1}]},'1');
   }
   assert.deepEqual(ids,['2765a27f0b594e569a8885821aa0a79a','2765a27f0b594e569a8885821aa0a79b','legacy-id']);
 }finally{globalThis.fetch=oldFetch;process.env=oldEnv;}
});

test('order lookup uses the same compact reference and historical account; invalid references never reach Printful',async()=>{
 const oldFetch=globalThis.fetch;const oldEnv={...process.env};
 Object.assign(process.env,{PRINTFUL_STORE_ID:'1',PRINTFUL_API_TOKEN:'old',PRINTFUL_NEXT_STORE_ID:'2',PRINTFUL_NEXT_API_TOKEN:'new',PRINTFUL_CONNECTION_SWITCH:'true'});
 let calls=0;
 globalThis.fetch=async(url,init)=>{
   calls++;assert.equal(String(url),'https://api.printful.com/orders/@2765a27f0b594e569a8885821aa0a79a');
   assert.equal(new Headers(init?.headers).get('X-PF-Store-Id'),'1');
   return Response.json({result:{id:5}});
 };
 try {
   await getOrderByExternalId('2765a27f-0b59-4e56-9a88-85821aa0a79a','1');
   for(const id of ['a'.repeat(33),'bad/reference',''])await assert.rejects(getOrderByExternalId(id,'1'),/Invalid Printful order reference/);
   assert.equal(calls,1);
 }finally{globalThis.fetch=oldFetch;process.env=oldEnv;}
});

test('admin order reads use the recorded fulfillment account and bypass the cache',async()=>{
 const oldFetch=globalThis.fetch;const oldEnv={...process.env};
 Object.assign(process.env,{PRINTFUL_STORE_ID:'1',PRINTFUL_API_TOKEN:'old',PRINTFUL_NEXT_STORE_ID:'2',PRINTFUL_NEXT_API_TOKEN:'new',PRINTFUL_CONNECTION_SWITCH:'true'});
 globalThis.fetch=async(url,init)=>{
  assert.equal(String(url),'https://api.printful.com/orders/123');
  assert.equal(new Headers(init?.headers).get('X-PF-Store-Id'),'1');
  assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer old');
  assert.equal(init?.cache,'no-store');assert.ok(init?.signal);
  return Response.json({result:{id:123,status:'pending'}});
 };
 try{assert.equal((await getOrder(123,'1')).status,'pending')}finally{globalThis.fetch=oldFetch;process.env=oldEnv}
});
