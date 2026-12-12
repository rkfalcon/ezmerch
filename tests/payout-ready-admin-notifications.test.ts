import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createEarningsFixture } from "./helpers/earnings-database";

const migration = "supabase/migrations/20261205140431_payout_ready_admin_notifications.sql";
const adminA = "00000000-0000-0000-0000-000000000001";
const adminB = "00000000-0000-0000-0000-000000000002";

test("payout readiness emails every admin once per store, without backfilling or notifying owners", async () => {
  const { pg, sid } = await createEarningsFixture();
  try {
    // Use the real shared notifier; the remaining lifecycle migration needs auth fixtures.
    await pg.exec(readFileSync("supabase/migrations/20260917200600_admin_lifecycle_notifications.sql", "utf8")
      .split("create function private.user_notify_label")[0]);
    await pg.exec(`insert into user_roles values ('${adminA}','admin'),('${adminB}','admin'),('${sid}','store_owner');
      update stores set stripe_account_id='acct_existing' where id='${sid}';
      select record_payout_readiness('acct_existing', '2026-12-01');`);
    await pg.exec(readFileSync(migration, "utf8"));
    assert.equal((await pg.query("select * from notification_emails")).rows.length, 0);
    for (const suffix of ["11", "12"]) {
      const id = `00000000-0000-0000-0000-0000000000${suffix}`;
      await pg.exec(`insert into stores(id,name,slug,owner_id,stripe_account_id,claimed)
        values('${id}','Store ${suffix}','store-${suffix}','${sid}','acct_${suffix}',true);
        select record_payout_readiness('acct_${suffix}','2026-12-05');
        select record_payout_readiness('acct_${suffix}','2026-12-06');
        select record_payout_readiness('acct_${suffix}','2026-12-04');`);
      const { rows } = await pg.query<{recipient_id: string; title: string; message: string; href: string}>(
        "select recipient_id,title,message,href from notifications where store_id=$1 order by recipient_id", [id]);
      assert.deepEqual(rows.map(r => r.recipient_id), [adminA, adminB]);
      assert.equal(rows[0].title, "Store payouts ready");
      assert.match(rows[0].message, new RegExp(`Store ${suffix}.*store-${suffix}`));
      assert.match(rows[0].message, /not a bank payout confirmation/i);
      assert.equal(rows[0].href, `/dashboard/admin/stores/${id}`);
      // Reconnecting an account must not repeat the store's setup-completed email.
      await pg.exec(`update stores set stripe_account_id='acct_replaced_${suffix}' where id='${id}';
        select record_payout_readiness('acct_replaced_${suffix}',now());`);
    }
    assert.equal((await pg.query("select * from notification_emails")).rows.length, 4);
    await pg.exec(`insert into stores(id,name,slug,stripe_account_id,claimed)
      values('00000000-0000-0000-0000-000000000099','Unclaimed','unclaimed','acct_unclaimed',false);
      select record_payout_readiness('acct_unclaimed',now());
      select record_payout_readiness('acct_unknown',now());`);
    assert.equal((await pg.query("select * from notification_emails")).rows.length, 4);
    for (const role of ["anon", "authenticated"]) {
      await pg.exec(`set role ${role}`);
      await assert.rejects(pg.exec("select record_payout_readiness('acct_11',now())"), /permission denied/);
      await pg.exec("reset role");
    }
  } finally {
    await pg.close();
  }
});
