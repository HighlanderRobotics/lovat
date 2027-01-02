import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { stage } from "../tools/stage-auth0.mjs";

const issuer = "https://tenant.invalid/";
function account(id, extra = {}) {
  return {
    user_id: "auth0|" + id,
    identities: [{ provider: "auth0", user_id: id }],
    email: id + "@example.org",
    email_verified: true,
    blocked: false,
    mfaRequired: false,
    ...extra,
  };
}
test("stage Auth0 accounts in an isolated PostgreSQL database", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
 CREATE TABLE "User" (id TEXT PRIMARY KEY, email TEXT UNIQUE);
 CREATE TABLE "AppIdentity" (id TEXT PRIMARY KEY,issuer TEXT,subject TEXT,"legacyUserId" TEXT UNIQUE,"displayName" TEXT,email TEXT, UNIQUE(issuer,subject));
 INSERT INTO "User" VALUES ('auth0|lead','Lead@example.org'),('auth0|legacy','legacy@example.org');
 INSERT INTO "AppIdentity" VALUES ('1','https://tenant.invalid/','auth0|lead','auth0|lead','Custom','lead@example.org'),
 ('2','https://tenant.invalid/','auth0|app',NULL,'App','app@example.org'),
 ('3','https://tenant.invalid/','google-oauth2|owned',NULL,'Owned','owned@example.org');
 `);
  await db.exec(
    readFileSync(
      new URL(
        "../prisma/migrations/20270101010000_better_auth/migration.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const lead = account("lead");
  lead.identities.push({ provider: "google-oauth2", user_id: "free" });
  const app = account("app");
  const state = async () =>
    (
      await db.query(
        'SELECT id,"authUserId","authSwitchedAt" FROM "AppIdentity" ORDER BY id',
      )
    ).rows;
  const original = await state();
  await t.test(
    "dry run preserves all data and separates missing accounts",
    async () => {
      assert.deepEqual(
        await stage(db, issuer, [
          lead,
          app,
          account("legacy"),
          account("unknown"),
        ]),
        { ready: 2, legacyOnly: 1, unmatched: 1 },
      );
      assert.deepEqual(await state(), original);
    },
  );
  await t.test(
    "never uses shared emails, foreign issuers or linked IDs to claim accounts",
    async () => {
      assert.deepEqual(
        await stage(
          db,
          issuer,
          [lead, account("other", { email: "LEAD@example.org" })],
          true,
        ),
        { duplicate: 2 },
      );
      assert.deepEqual(
        await stage(
          db,
          issuer,
          [
            {
              ...lead,
              identities: [
                ...lead.identities,
                { provider: "google-oauth2", user_id: "owned" },
              ],
            },
          ],
          true,
        ),
        { linkedConflict: 1 },
      );
      assert.deepEqual(
        await stage(
          db,
          issuer,
          [{ ...lead, email: "wrong@example.org" }],
          true,
        ),
        { emailConflict: 1 },
      );
      assert.deepEqual(
        await stage(db, "https://other.invalid/", [lead], true),
        { ownerConflict: 1 },
      );
      assert.deepEqual(await state(), original);
    },
  );
  await t.test("missing or unsafe eligibility evidence is held", async () => {
    for (const fields of [
      { blocked: true },
      { mfaRequired: true },
      { email_verified: false },
      { blocked: undefined },
      { identities: [] },
    ]) {
      assert.deepEqual(
        await stage(db, issuer, [{ ...lead, ...fields }], true),
        { review: 1 },
      );
    }
    assert.deepEqual(await state(), original);
  });
  await t.test(
    "database error on the second row rolls back every insert",
    async () => {
      await db.exec(
        `ALTER TABLE "AuthUser" ADD CONSTRAINT interrupted CHECK(name != 'App')`,
      );
      await assert.rejects(stage(db, issuer, [lead, app], true));
      assert.deepEqual(await state(), original);
      assert.deepEqual((await db.query('SELECT * FROM "AuthUser"')).rows, []);
      await db.exec('ALTER TABLE "AuthUser" DROP CONSTRAINT interrupted');
    },
  );
  await t.test(
    "repeat import preserves identity, login methods and cutover state",
    async () => {
      assert.deepEqual(await stage(db, issuer, [lead, app], true), {
        created: 2,
      });
      const staged = await state();
      assert.ok(staged[0].authUserId && staged[1].authUserId);
      assert.deepEqual(await stage(db, issuer, [lead, app], true), {
        staged: 2,
      });
      assert.deepEqual(await state(), staged);
      assert.equal(staged[0].authSwitchedAt, null);
      assert.deepEqual(
        (
          await db.query('SELECT name FROM "AuthUser" WHERE id=$1', [
            staged[0].authUserId,
          ])
        ).rows,
        [{ name: "Custom" }],
      );
      assert.deepEqual(
        (
          await db.query(
            'SELECT "providerId","accountId",password FROM "AuthAccount" WHERE "userId"=$1',
            [staged[0].authUserId],
          )
        ).rows,
        [{ providerId: "auth0", accountId: lead.user_id, password: null }],
      );
      assert.deepEqual(
        (await db.query('SELECT * FROM "AuthSession"')).rows,
        [],
      );
      await assert.rejects(
        db.query('UPDATE "AppIdentity" SET "authUserId"=$1 WHERE id=$2', [
          staged[0].authUserId,
          "2",
        ]),
      );
      await db.exec(
        `UPDATE "AppIdentity" SET "authSwitchedAt"=now() WHERE id='1'`,
      );
      assert.deepEqual(await stage(db, issuer, [lead], true), { switched: 1 });
    },
  );
});
