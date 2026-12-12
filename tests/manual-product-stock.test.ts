import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
test('only the service worker can set manual stock; template stock remains authoritative', async()=>{
 const db=new PGlite();
 try {
 await db.exec(`create schema private; create schema auth;
 create function auth.role() returns text language sql as $$ select current_setting('request.jwt.claim.role',true) $$;
 create table product_templates(id int primary key,supplier_stock jsonb);
 create table products(id int primary key,template_id int,supplier_stock jsonb);
 insert into product_templates values(1,'{"available":[1]}');`);
 await db.exec(readFileSync('supabase/migrations/20261210164802_manual_product_fulfillment.sql','utf8'));
 await db.exec(`create trigger product_supplier_stock before insert or update on products for each row execute function private.apply_product_stock();
 select set_config('request.jwt.claim.role','authenticated',false);
 insert into products values(1,null,'{"available":[1]}');`);
 assert.equal((await db.query<{supplier_stock:unknown}>('select supplier_stock from products')).rows[0].supplier_stock,null);
 await db.exec(`select set_config('request.jwt.claim.role','service_role',false); update products set supplier_stock='{"available":[2]}';`);
 assert.deepEqual((await db.query<{supplier_stock:unknown}>('select supplier_stock from products')).rows[0].supplier_stock,{available:[2]});
 await db.exec(`select set_config('request.jwt.claim.role','authenticated',false); update products set supplier_stock='{"available":[3]}';`);
 assert.deepEqual((await db.query<{supplier_stock:unknown}>('select supplier_stock from products')).rows[0].supplier_stock,{available:[2]});
 await db.exec(`select set_config('request.jwt.claim.role','service_role',false); update products set template_id=1,supplier_stock='{"available":[3]}';`);
 assert.deepEqual((await db.query<{supplier_stock:unknown}>('select supplier_stock from products')).rows[0].supplier_stock,{available:[1]});
 }finally{await db.close();}
});
