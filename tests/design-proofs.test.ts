import test from 'node:test';
import assert from 'node:assert/strict';
import { proofPreview, proofVersion, validateProofAction, type ApprovalSheet } from '../lib/design-proof-data';
import { actOnDesignProof } from '../lib/design-proof-actions';

const sheet: ApprovalSheet = { id: 1, confirm_hash: 'secret', status: 'waiting_for_action', updated_at: '2026-12-11T16:00:00Z', recommended_design: 'https://files.cdn.printful.com/new.png', submitted_design: 'javascript:bad', issues: [{topic:'Text',description:'<p>Larger <strong>text</strong></p>'}] };
test('proof versions detect revisions and previews never expose approval credentials or unsafe links',()=>{
 assert.equal(proofVersion(sheet),proofVersion({...sheet}));
 assert.notEqual(proofVersion(sheet),proofVersion({...sheet,updated_at:'2026-12-11T17:00:00Z'}));
 assert.notEqual(proofVersion(sheet),proofVersion({...sheet,recommended_design:'https://files.cdn.printful.com/revised.png'}));
 const preview=proofPreview(sheet);assert.equal(preview.submittedImage,null);assert.equal(preview.issues[0].description,'Larger text');assert.doesNotMatch(JSON.stringify(preview),/secret|confirm_hash|javascript/);
 assert.throws(()=>validateProofAction(sheet,'stale','approve',''),/changed/);
 assert.throws(()=>validateProofAction({...sheet,status:'changes_requested'},proofVersion(sheet),'approve',''),/changed/);
 assert.throws(()=>validateProofAction(sheet,proofVersion(sheet),'request_changes',' '),/Describe/);
});

test('proof submission refuses stale and concurrent actions and records ambiguous results without retries',async()=>{
 const version=proofVersion(sheet);let live=sheet;let posted=0;let fail=false;let conflict=false;
 const row={id:'proof',order_id:'order',printful_store_id:'store',supplier_sheet_id:1,orders:{status:'fulfilling'},version,status:'waiting_for_action',action_state:'idle'};
 const db={from(){let patch:Record<string,unknown>|undefined;const q={select(){return q},eq(){return q},single:async()=>({data:{...row},error:null}),maybeSingle:async()=>({data:{...row},error:null}),update(p:Record<string,unknown>){patch=p;return q},then(resolve:(v:unknown)=>void){if(patch?.action_state==='in_flight'&&conflict)return resolve({data:[],error:null});if(patch)Object.assign(row,patch);resolve({data:[{id:row.id}],error:null})}};return q}} as unknown as NonNullable<Parameters<typeof actOnDesignProof>[2]>['db'];
 const deps={db,list:async()=>[live],submit:async()=>{posted++;if(fail)throw Error('timeout');return {}}};
 const input={orderId:'order',proofId:'proof',version,action:'approve' as const,message:''};
 await assert.rejects(actOnDesignProof({...input,version:'stale'},'admin',deps),/changed/);assert.equal(posted,0);
 conflict=true;await assert.rejects(actOnDesignProof(input,'admin',deps),/Another admin/);assert.equal(posted,0);
 conflict=false;fail=true;await assert.rejects(actOnDesignProof(input,'admin',deps),/could not be confirmed/);assert.equal(posted,1);assert.equal(row.action_state,'uncertain');
 await assert.rejects(actOnDesignProof(input,'admin',deps),/already pending/);assert.equal(posted,1);
 row.action_state='idle';fail=false;live={...sheet,status:'waiting_for_action'};
 await actOnDesignProof(input,'admin',deps);assert.equal(row.status,'approved');assert.equal(posted,2);
 await assert.rejects(actOnDesignProof(input,'admin',deps),/no longer awaiting/);assert.equal(posted,2);
});
