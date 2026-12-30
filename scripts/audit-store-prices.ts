import {writeFileSync} from 'node:fs';
import {createAdminClient} from '../lib/supabase/admin';
import {PrintfulClient} from '../lib/lineup/printful';
import {quoteCheckoutCosts} from '../lib/checkout-costs';
import {enabledVariants,type ColorVariant} from '../lib/product-colors';
async function main(){
 const db=createAdminClient(),store=process.argv[2];if(!store)throw Error('Store ID required');
 const {data:c}=await db.from('fulfillment_connection').select('*').eq('id',true).single();if(!c||c.paused)throw Error('Fulfillment paused');
 const client=new PrintfulClient(async(url,init)=>{await new Promise(r=>setTimeout(r,1200));return fetch(url,init);},c.store_id);
 const {data:ps,error}=await db.from('products').select('*').eq('store_id',store).eq('published',true).eq('global_active',true);if(error)throw error;
 const result=[];
 for(const p of ps??[]){
 const vs:ColorVariant[]=enabledVariants(typeof p.variants==='string'?JSON.parse(p.variants):p.variants,p.enabled_colors,p.global_enabled_colors);
 const detail=await client.request<{variant:{product_id:number}}>(`/products/variant/${vs[0].variant_id}`);
 const catalog=await client.product(detail.variant.product_id);
 const groups=new Map<string,ColorVariant[]>();
 for(const v of vs){const cv=catalog.variants.find(c=>c.id===v.variant_id);if(!cv)throw Error('Missing catalog variant');const key=cv.price;groups.set(key,[...(groups.get(key)??[]),v]);}
 const prices=[];
 for(const [base,variants] of groups){
 const quote=await quoteCheckoutCosts({name:'VeryMerch validation',address1:'19749 Dearborn St',city:'Chatsworth',state_code:'CA',country_code:'US',zip:'91311'},[{printfulSyncVariantId:variants[0].sync_variant_id!,quantity:1}],client);
 prices.push({base,productionCostCents:quote.productionCostCents,variants:variants.map(v=>({id:v.variant_id,size:v.size,color:v.color,retailCents:Math.round(Number(v.retail_price)*100)}))});
 }
 const row={id:p.id,title:p.title,prices};result.push(row);writeFileSync(`/tmp/store-prices-${store}.json`,JSON.stringify(result,null,2),{mode:0o600});
 console.log(JSON.stringify({title:p.title,groups:prices.length,belowCost:prices.flatMap(g=>g.variants.filter(v=>v.retailCents<=g.productionCostCents).map(v=>({size:v.size,color:v.color,price:v.retailCents,cost:g.productionCostCents})))}));
 }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
