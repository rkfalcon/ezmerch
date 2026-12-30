import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as React from 'react';
import * as runtime from 'react/jsx-runtime';

function harness(uploadOk = true) {
 const state: unknown[] = []; let cursor = 0;
 const paths: string[] = []; let creates = 0; let upload: FormData | undefined;
 const box = (props: Record<string, unknown>) => React.createElement('div', props);
 const modules: Record<string, unknown> = {
  react: {...React, useState(initial: unknown) { const i=cursor++; if (!(i in state)) state[i]=initial; return [state[i], (value:unknown)=>{state[i]=value;}]; }},
  'react/jsx-runtime':runtime,
  'next/navigation':{useRouter:()=>({push:(path:string)=>paths.push(path),refresh(){}})},
  '@/components/ui/button':{Button:box}, '@/components/ui/input':{Input:box}, '@/components/ui/label':{Label:box},
  '@/components/ui/card':Object.fromEntries(['Card','CardContent','CardDescription','CardHeader','CardTitle'].map(k=>[k,box])),
  './logo-file-input':{LogoFileInput:box}, './lineup-logo':{LineupLogo:box},
  '@/app/actions/store-settings':{updateStoreSettings:async()=>({success:true})},
  '@/app/actions/stores':{createStore:async()=>{creates++;return {data:{id:'new-store'}};},updateStore:async()=>({success:true})},
 };
 const exports: {StoreForm?:(props:object)=>React.ReactElement} = {};
 const code=ts.transpileModule(readFileSync('components/dashboard/store-form.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function('require','exports','fetch',code)((name:string)=>{if(!(name in modules))throw Error(name);return modules[name];},exports,async(_url:string,options:{body:FormData})=>{upload=options.body;return {ok:uploadOk,json:async()=>uploadOk?{success:true}:{error:'Upload unavailable'}};});
 return {render(){cursor=0;return exports.StoreForm!({});},paths,get creates(){return creates;},get upload(){return upload;}};
}

test('admin creation sends the prepared logo to the existing lineup endpoint and opens product progress',async()=>{
 const h=harness();const form=h.render();
 const data=new FormData();data.set('preparationId','prepared-logo');data.set('name','Mostly Smoked');
 await (form.props as {action:(data:FormData)=>Promise<void>}).action(data);
 assert.equal(h.creates,1);assert.equal(h.upload?.get('storeId'),'new-store');
 assert.equal(h.upload?.get('preparationId'),'prepared-logo');
 assert.deepEqual(h.paths,['/dashboard/admin/stores/new-store?tab=products']);
});
test('failed logo upload keeps the created store and offers setup continuation instead of creating another store',async()=>{
 const h=harness(false); const form=h.render();
 await (form.props as {action:(data:FormData)=>Promise<void>}).action(new FormData());
 const recovery=h.render();assert.equal(recovery.type,'div');assert.equal(h.creates,1);assert.deepEqual(h.paths,[]);
 const serialized=JSON.stringify(recovery);assert.match(serialized,/new-store/);assert.match(serialized,/Upload unavailable/);
});
