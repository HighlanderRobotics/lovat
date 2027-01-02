import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mappedIdentity } from "../dist/auth-pilot.js";
test(
  "resolve a staged Auth0 subject without changing the Dashboard identity",
  { skip: process.env.LOVAT_DB_TEST !== "1" },
  async () => {
    const { createDb } = await import("@lovat/db");
    const db = createDb(process.env.DATABASE_URL);
    const id = randomUUID(),
      subject = "auth0|" + id,
      issuer = "https://sandbox.invalid/";
    try {
      await db.authUser.create({
        data: {
          id,
          name: "Pilot",
          email: id + "@example.invalid",
          accounts: {
            create: {
              id: randomUUID(),
              providerId: "auth0",
              accountId: subject,
            },
          },
        },
      });
      const identity = await db.appIdentity.create({
        data: { issuer, subject, displayName: "Preserved", authUserId: id },
      });
      assert.equal(await mappedIdentity(db, issuer, id), identity.id);
      assert.equal(
        await mappedIdentity(db, "https://other.invalid/", id),
        null,
      );
      await db.appIdentity.update({
        where: { id: identity.id },
        data: { authSwitchedAt: new Date() },
      });
      assert.equal(await mappedIdentity(db, issuer, id), null);
    } finally {
      await db.appIdentity.deleteMany({ where: { authUserId: id } });
      await db.authUser.deleteMany({ where: { id } });
      await db.$disconnect();
    }
  },
);
