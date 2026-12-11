import test from 'node:test';
import assert from 'node:assert/strict';
import {recordDesignApprovalHold} from '../lib/design-approval-hold';

test('approval event is store-scoped, idempotent, and cannot reopen refunded or released orders', async()=>{
 let providerStatus='onhold', localStatus='fulfilling', trackingStatus='on_hold', conflict=false;
 const filters:unknown[]=[];const writes:Record<string,unknown>[]=[];
 const db={from(table:string){const q={select(){return q},eq(k:string,v:unknown){filters.push([table,k,v]);return q},maybeSingle:async()=>({data:{id:'order',status:localStatus},error:null}),single:async()=>({data:{status:trackingStatus,revision:3},error:null}),update(p:Record<string,unknown>){writes.push(p);const mutation={eq(){return mutation},select:async()=>({data:conflict?[]:[{order_id:'order'}],error:null})};return mutation}};return q}} as unknown as Parameters<typeof recordDesignApprovalHold>[2];
 const supplier=(async()=>({status:providerStatus})) as unknown as Parameters<typeof recordDesignApprovalHold>[3];
 await recordDesignApprovalHold(194355549,'account',db,supplier);
 assert.equal(writes[0].status,'awaiting_design_approval');assert.equal(writes[0].revision,4);
 assert.ok(filters.some(f=>JSON.stringify(f)===JSON.stringify(['orders','printful_store_id','account'])));
 trackingStatus='awaiting_design_approval';await recordDesignApprovalHold(194355549,'account',db,supplier);assert.equal(writes.length,1);
 trackingStatus='on_hold';localStatus='refunded';await recordDesignApprovalHold(194355549,'account',db,supplier);assert.equal(writes.length,1);
 localStatus='fulfilling';providerStatus='inprocess';await recordDesignApprovalHold(194355549,'account',db,supplier);assert.equal(writes.length,1);
 providerStatus='onhold';conflict=true;await assert.rejects(recordDesignApprovalHold(194355549,'account',db,supplier),/concurrently/);
});
