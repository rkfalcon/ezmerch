import {readFileSync,writeFileSync} from 'node:fs';
import {createAdminClient} from '../lib/supabase/admin';
import type {ColorVariant} from '../lib/product-colors';
async function main(){
 const store=process.argv[2];if(!store||!/^[a-f0-9-]{36}$/.test(store))throw Error('Store UUID required');
 const report: {id:string;title:string;prices:{productionCostCents:number;variants:{id:number;retailCents:number}[]}[]}[]=JSON.parse(readFileSync(`/tmp/store-prices-${store}.json`,'utf8'));
 const db=createAdminClient();
 const {data:products,error}=await db.from('products').select('*').eq('store_id',store).eq('published',true).eq('global_active',true);if(error)throw error;
 if(products?.length!==report.length||products.some(p=>!report.some(r=>r.id===p.id)))throw Error('Price audit does not cover the current published catalog');
 const plan=[];
 for(const r of report){
  const p=products.find(p=>p.id===r.id)!;
  const original=JSON.stringify(p);
  const variants: (ColorVariant&{minimum_price_cents?:number})[]=typeof p.variants==='string'?JSON.parse(p.variants):p.variants;
  const margins=r.prices.flatMap(g=>g.variants.map(v=>v.retailCents-g.productionCostCents)).filter(m=>m>0).sort((a,b)=>a-b);
  const usualMargin=margins[Math.floor(margins.length/2)];if(!usualMargin)throw Error('No positive typical margin');
  let count=0;const changedPrices=new Set<string>();
  for(const g of r.prices)for(const audited of g.variants){
   const v=variants.find(v=>v.variant_id===audited.id);if(!v||Math.round(Number(v.retail_price)*100)!==audited.retailCents)throw Error('Product changed since the audit');
   if(audited.retailCents<=g.productionCostCents){v.retail_price=((g.productionCostCents+usualMargin)/100).toFixed(2);v.minimum_price_cents=g.productionCostCents+1;count++;changedPrices.add(v.retail_price);}
  }
  if(!count)continue;
  plan.push({id:p.id,title:p.title,count,prices:[...changedPrices]});
  if(process.argv.includes('--apply')){
   writeFileSync(`/tmp/store-price-${p.id}-before.json`,original,{mode:0o600,flag:'wx'});
   const {error:save}=await db.from('products').update({variants}).eq('id',p.id).eq('updated_at',p.updated_at).select('id').single();if(save)throw save;
  }
 }
 console.log(JSON.stringify({applied:process.argv.includes('--apply'),plan}));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
