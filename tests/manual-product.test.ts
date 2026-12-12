import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fulfillmentReadyVariants } from '../lib/product-fulfillment';
import { PrintfulClient, PrintfulError } from '../lib/lineup/printful';
import { connectManualProduct } from '../lib/manual-product';

test('unsynced and invalid-price variants cannot be offered for purchase', () => {
  const variants = [{variant_id:1,retail_price:'37'}, {variant_id:2,sync_variant_id:22,retail_price:'37'}, {variant_id:3,sync_variant_id:23,retail_price:'0'}];
  assert.deepEqual(fulfillmentReadyVariants(variants), [variants[1]]);
});
test('manual products save confirmed fulfillment IDs and reject incomplete sync results', async () => {
  const input = {id:'product',title:'Quarter zip',designUrl:'https://example.com/design.png',placement:'chest_left_dtf',variants:[{variant_id:1,retail_price:'37',color:'Black',size:'M',name:'Zip'}]};
  let submitted: {sync_variants:{files:{type:string}[]}[];sync_product:{external_id:string}} | undefined;
  const client = {request: async (path: string, body?: unknown) => {
    if(path.startsWith('/store/products/@')) throw new PrintfulError(404,'Not found');
    if(path==='/products/variant/1')return {variant:{product_id:1473}};
    if(path==='/store/products' && body){submitted=body as typeof submitted;return {id:77};}
    if(path==='/store/products/77')return {sync_variants:[{id:99,variant_id:1,synced:true}]};
    throw Error(path);
  },product:async()=>({product:{id:1473,techniques:[{key:'DTFILM',is_default:true}],files:[{type:'chest_left_dtf'}]},variants:[{id:1,price:'27',in_stock:true} ]})};
  const result=await connectManualProduct(input,client as unknown as PrintfulClient);
  assert.equal(result.variants[0].sync_variant_id,99);
  assert.equal(submitted!.sync_variants[0].files[0].type,'chest_left_dtf');
  assert.equal(submitted!.sync_product.external_id,'product');
  client.request=async(path:string)=>{if(path.startsWith('/store/products/@'))throw new PrintfulError(404,'Not found');return path.startsWith('/products/variant/')?{variant:{product_id:1473}}:path==='/store/products'?{id:77}:{sync_variants:[]};};
  await assert.rejects(()=>connectManualProduct(input,client as unknown as PrintfulClient),/not finished/);
});
test('variants below a verified fulfillment cost stay unavailable until repriced', () => {
 const v={sync_variant_id:1,retail_price:'20',minimum_price_cents:2092};
 assert.deepEqual(fulfillmentReadyVariants([v]),[]);
 assert.deepEqual(fulfillmentReadyVariants([{...v,retail_price:'25'}]),[{...v,retail_price:'25'}]);
});
