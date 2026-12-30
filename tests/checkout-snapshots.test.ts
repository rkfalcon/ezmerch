import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

test('checkout snapshots are private and immutable to application roles', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create table public.stores (id uuid primary key);
      insert into stores values ('00000000-0000-0000-0000-000000000001');`);
    await db.exec(readFileSync('supabase/migrations/20261210170935_checkout_snapshots.sql','utf8'));
    await db.exec(`set role service_role;
      insert into checkout_snapshots(store_id,total_cents,items,shipping_address)
      values ('00000000-0000-0000-0000-000000000001',21779,'[{"quantity":6}]','{"address1":"test"}');`);
    assert.equal((await db.query('select * from checkout_snapshots')).rows.length,1);
    await assert.rejects(db.exec('update checkout_snapshots set total_cents=0'), /permission denied/);
    await assert.rejects(db.exec('delete from checkout_snapshots'), /permission denied/);
    for (const role of ['anon','authenticated']) {
      await db.exec(`reset role; set role ${role}`);
      await assert.rejects(db.query('select * from checkout_snapshots'), /permission denied/);
      await assert.rejects(db.exec(`insert into checkout_snapshots(store_id,total_cents,items,shipping_address)
        values ('00000000-0000-0000-0000-000000000001',0,'[{}]','{}')`), /permission denied/);
    }
    await db.exec('reset role');
    const result=await db.query<{relrowsecurity:boolean}>("select relrowsecurity from pg_class where relname='checkout_snapshots'");
    assert.equal(result.rows[0].relrowsecurity,true);
  } finally { await db.close(); }
});
