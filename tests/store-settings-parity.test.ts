import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as React from 'react';
import * as runtime from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
function load(path:string,modules:Record<string,unknown>){
 const code=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const exports:Record<string,React.ComponentType<Record<string,unknown>>>={};
 new Function('require','exports',code)((name:string)=>{if(!(name in modules))throw Error(name);return modules[name];},exports);
 return exports;
}
const store={id:'store',name:'Store',slug:'store',website_url:'https://example.com',logo_url:null,brand_colors:{primary:'#123456',accent:'#abcdef'},shipping_policy:'passthrough',shipping_discount_cents:0,claim_token:null};
test('owner and admin settings share logo, appearance and all editable store fields',()=>{
 const marker=(name:string)=>function Section(props:Record<string,unknown>){return React.createElement('div',{'data-section':name,'data-admin':String(props.adminView??false)});};
 const {StoreSettingsForm}=load('components/dashboard/store-settings-form.tsx',{
  'react/jsx-runtime':runtime,
  './lineup-logo':{LineupLogo:marker('logo')},
  './store-banner-form':{StoreBannerForm:marker('appearance')},
  './store-form':{StoreForm:marker('details')},
 });
 for(const adminView of [false,true]){
  const html=renderToStaticMarkup(React.createElement(StoreSettingsForm,{store,adminView}));
  for(const section of ['logo','appearance','details'])assert.match(html,new RegExp(`data-section="${section}"`));
  assert.match(html,new RegExp(`data-admin="${adminView}"`));
 }
});
test('shared detail form shows every owner field to admin but hides admin-only controls from owners',()=>{
 const box=({children}:React.PropsWithChildren)=>React.createElement('div',null,children);
 const {StoreForm}=load('components/dashboard/store-form.tsx',{
  'react/jsx-runtime':runtime,react:React,'next/navigation':{useRouter:()=>({push(){},refresh(){}})},
  '@/components/ui/button':{Button:box},'@/components/ui/input':{Input:(p:React.InputHTMLAttributes<HTMLInputElement>)=>React.createElement('input',p)},
  '@/components/ui/label':{Label:(p:React.LabelHTMLAttributes<HTMLLabelElement>)=>React.createElement('label',p)},
  '@/components/ui/card':Object.fromEntries(['Card','CardContent','CardDescription','CardHeader','CardTitle'].map(k=>[k,box])),
  './logo-file-input':{LogoFileInput:box},'./lineup-logo':{LineupLogo:box},
  '@/app/actions/stores':{createStore:async()=>({}),updateStore:async()=>({})},
  '@/app/actions/store-settings':{updateStoreSettings:async()=>({})},
 });
 const render=(adminView:boolean)=>renderToStaticMarkup(React.createElement(StoreForm,{store,adminView}));
 const owner=render(false),admin=render(true);
 const names=(html:string)=>[...html.matchAll(/name="([^"]+)"/g)].map(m=>m[1]).filter(n=>!n.startsWith('$'));
 assert.ok(!names(owner).includes('showOnHomepage'));
 assert.ok(names(admin).includes('showOnHomepage'));
 for(const name of names(owner))assert.ok(names(admin).includes(name),name);
 for(const name of ['name','websiteUrl','primaryColor','accentColor'])assert.ok(names(owner).includes(name),name);
});
