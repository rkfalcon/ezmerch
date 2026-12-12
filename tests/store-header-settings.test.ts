import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {storeSettingsValues} from '../lib/store-settings';
async function save(website: string, failure = false, admin = false) {
 const writes: Record<string,unknown>[] = [], filters: unknown[][] = [], refreshed: unknown[][] = [];
 const query = {
  update(value: Record<string,unknown>) {writes.push(value);return query;},
  eq(...args: unknown[]) {filters.push(args);return query;},
  select(){return query;},
  async single(){return {data: failure?null:{slug:'sundaysauce'},error:failure?{message:'Save failed'}:null};},
  then(resolve: (v: unknown)=>unknown){return Promise.resolve({error:failure?{message:'Save failed'}:null}).then(resolve);},
 };
 const modules: Record<string,unknown> = {
  '@/lib/auth':{requireStoreOwner:async()=>({id:'owner',storeId:'owned-store'}),requireAdmin:async()=>({id:'admin'})},
  '@/lib/supabase/server':{createClient:async()=>({from:()=>query})},
  '@/lib/store-settings':{storeSettingsValues},
  '@/lib/reserved-slugs':{validateSlug:()=>({valid:true})},
  'next/cache':{revalidatePath:(...args:unknown[])=>refreshed.push(args)},
 };
 const code=ts.transpileModule(readFileSync(admin?'app/actions/stores.ts':'app/actions/store-settings.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={} as {updateStore:(id:string,form:FormData)=>Promise<{error?:string;success?:boolean}>;updateStoreSettings:(form:FormData)=>Promise<{error?:string;success?:boolean}>};
 new Function('require','exports',code)((name:string)=>{if(!modules[name])throw Error(name);return modules[name];},exports);
 const form=new FormData();form.set('name','Sunday Sauce');form.set('websiteUrl',website);form.set('slug','untrusted-slug');form.set('primaryColor','#123456');form.set('accentColor','#abcdef');form.set('shippingPolicy','passthrough');form.set('shippingDiscountCents','0');
 const result=admin?await exports.updateStore('owned-store',form):await exports.updateStoreSettings(form);
 return {result,writes,filters,refreshed};
}
test('owner saves a normalized header destination and refreshes the actual store layout',async()=>{
 const r=await save(' sunday.example.com/podcast ');
 assert.equal(r.result.success,true);assert.equal(r.writes[0].website_url,'https://sunday.example.com/podcast');
 assert.ok(r.filters.some(f=>f[0]==='id'&&f[1]==='owned-store'));
 assert.ok(r.refreshed.some(f=>f[0]==='/sundaysauce'&&f[1]==='layout'));
 assert.ok(!r.refreshed.some(f=>f[0]==='/untrusted-slug'));
});
test('blank header destination clears the website and restores storefront fallback',async()=>{
 const r=await save('  ');assert.equal(r.writes[0].website_url,null);assert.equal(r.result.success,true);
});
test('unsafe and invalid destinations do not reach the database',async()=>{
 for(const url of ['javascript:alert(1)','data:text/html,test','ftp://example.com','https://user:pass@example.com','not a url']){
  const r=await save(url);assert.ok(r.result.error,url);assert.equal(r.writes.length,0,url);
 }
});
test('database failures do not claim success or revalidate',async()=>{
 const r=await save('https://example.com',true);assert.equal(r.result.error,'Save failed');assert.equal(r.refreshed.length,0);
});

test('rendered storefront header uses the saved URL and falls back when cleared',async()=>{
 const React=await import('react');
 const runtime=await import('react/jsx-runtime');
 const {renderToStaticMarkup}=await import('react-dom/server');
 const modules:Record<string,unknown>={
  'react/jsx-runtime':runtime,
  './cart-provider':{useCart:()=>({totalItems:0})},
  './cart-sheet':{CartSheet:()=>null},
  './scroll-diagnostics':{ScrollDiagnostics:()=>null},
 };
 const code=ts.transpileModule(readFileSync('components/storefront/store-header.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const exports={} as {StoreHeader:React.ComponentType<{store:Record<string,unknown>}>};
 new Function('require','exports',code)((name:string)=>modules[name],exports);
 const base={name:'Sunday Sauce',slug:'sundaysauce',logo_url:null,brand_colors:{primary:'#000000'}};
 for (const admin of [false,true]) {
 const saved=await save('https://example.com/podcast',false,admin);
 const html=renderToStaticMarkup(React.createElement(exports.StoreHeader,{store:{...base,website_url:saved.writes[0].website_url}}));
 assert.match(html,/<a href="https:\/\/example.com\/podcast"/);
 assert.match(html, /target="_blank"/);
 assert.match(html, /rel="noopener noreferrer"/);
 const cleared=await save('',false,admin);
 const fallback=renderToStaticMarkup(React.createElement(exports.StoreHeader,{store:{...base,website_url:cleared.writes[0].website_url}}));
 assert.doesNotMatch(fallback, /target="_blank"/);
 assert.match(fallback,/<a href="\/sundaysauce"/);
 }
});

for (const admin of [false,true]) test(`${admin?'admin':'owner'} changes the shared header URL and can clear it`,async()=>{
 const saved=await save(' https://podcast.example.com/show ',false,admin);
 assert.equal(saved.result.success,true);assert.equal(saved.writes[0].website_url,'https://podcast.example.com/show');
 assert.deepEqual(saved.writes[0].brand_colors,{primary:'#123456',accent:'#abcdef'});
 assert.equal(saved.writes[0].name,'Sunday Sauce');
 assert.equal(saved.writes[0].shipping_policy,'passthrough');
 assert.equal(saved.writes[0].shipping_discount_cents,0);
 assert.ok(saved.filters.some(f=>f[0]==='id'&&f[1]==='owned-store'));
 assert.ok(saved.refreshed.some(f=>f[0]==='/sundaysauce'&&f[1]==='layout'));
 assert.equal((await save('',false,admin)).writes[0].website_url,null);
 const invalid=await save('javascript:alert(1)',false,admin);assert.ok(invalid.result.error);assert.equal(invalid.writes.length,0);
 const failed=await save('https://example.com',true,admin);assert.equal(failed.result.error,'Save failed');
});
