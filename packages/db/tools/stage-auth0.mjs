import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import pg from "pg";

const emailKey = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";
function index(rows, key) {
  const result = new Map();
  for (const row of rows) {
    const value = key(row);
    if (!result.has(value)) result.set(value, []);
    result.get(value).push(row);
  }
  return result;
}

// Input is a reviewed snapshot. Linked subjects detect conflicts, never establish ownership.
export async function stage(db, issuer, records, apply = false) {
  const url = new URL(issuer);
  if (
    url.protocol !== "https:" ||
    issuer !== url.origin + "/" ||
    !Array.isArray(records) ||
    !records.length
  )
    throw Error("Invalid snapshot");
  const rows = records.map((r) => {
    if (typeof r?.user_id !== "string" || !r.user_id.includes("|"))
      throw Error("Invalid subject");
    const subjects = new Set([r.user_id]);
    let primary = false;
    for (const i of r.identities ?? []) {
      if (!i?.provider || typeof i.user_id !== "string" || !i.user_id)
        throw Error("Invalid identity");
      const subject = i.provider + "|" + i.user_id;
      subjects.add(subject);
      if (subject === r.user_id) primary = true;
    }
    return {
      sub: r.user_id,
      email: emailKey(r.email),
      subjects: [...subjects],
      primary,
      eligible:
        r.email_verified === true &&
        r.blocked === false &&
        r.mfaRequired === false,
    };
  });
  const subjects = index(
    rows.flatMap((r) => r.subjects),
    (s) => s,
  );
  const emails = index(rows, (r) => r.email);
  await db.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
  try {
    const legacy = (await db.query('SELECT id,email FROM "User"')).rows;
    const apps = (
      await db.query(
        'SELECT id,issuer,subject,email,"legacyUserId","authUserId","authSwitchedAt","displayName" FROM "AppIdentity"',
      )
    ).rows;
    const users = (await db.query('SELECT id,email FROM "AuthUser"')).rows;
    const accounts = (
      await db.query(
        'SELECT "accountId","userId" FROM "AuthAccount" WHERE "providerId" = $1',
        ["auth0"],
      )
    ).rows;
    const bySub = new Map(
      apps.filter((a) => a.issuer === issuer).map((a) => [a.subject, a]),
    );
    const byLegacy = new Map(legacy.map((a) => [a.id, a]));
    const byOwner = new Map(
      apps.filter((a) => a.legacyUserId).map((a) => [a.legacyUserId, a]),
    );
    const byEmail = index([...legacy, ...apps, ...users], (a) =>
      emailKey(a.email),
    );
    const byAccount = new Map(accounts.map((a) => [a.accountId, a.userId]));
    const byAuth = new Map(users.map((a) => [a.id, a]));
    const totals = {};
    async function classify(r) {
      const a = bySub.get(r.sub),
        u = byLegacy.get(r.sub);
      if (!r.primary || !r.eligible || !/^\S+@[^@\s]+$/.test(r.email))
        return "review";
      if (
        emails.get(r.email).length !== 1 ||
        r.subjects.some((s) => subjects.get(s).length !== 1)
      )
        return "duplicate";
      if (
        r.subjects.some(
          (s) =>
            s !== r.sub &&
            (bySub.has(s) ||
              byLegacy.has(s) ||
              byOwner.has(s) ||
              byAccount.has(s)),
        )
      )
        return "linkedConflict";
      if (!a)
        return byOwner.has(r.sub)
          ? "ownerConflict"
          : u
            ? "legacyOnly"
            : "unmatched";
      if ((a.legacyUserId ?? null) !== (u?.id ?? null)) return "ownerConflict";
      if (a.authSwitchedAt) return "switched";
      const prior = byAuth.get(a.authUserId);
      if (
        emailKey(a.email) !== r.email ||
        (u && emailKey(u.email) !== r.email) ||
        (byEmail.get(r.email) ?? []).some(
          (x) => x !== a && x !== u && x !== prior,
        )
      )
        return "emailConflict";
      if (a.authUserId || byAccount.has(r.sub)) {
        return prior &&
          prior.id === byAccount.get(r.sub) &&
          emailKey(prior.email) === r.email
          ? "staged"
          : "ownerConflict";
      }
      if (!apply) return "ready";
      const id = randomUUID();
      await db.query(
        'INSERT INTO "AuthUser" (id,name,email,"emailVerified","updatedAt") VALUES ($1,$2,$3,true,now())',
        [id, a.displayName, r.email],
      );
      await db.query(
        'INSERT INTO "AuthAccount" (id,"providerId","accountId","userId","updatedAt") VALUES ($1,$2,$3,$4,now())',
        [randomUUID(), "auth0", r.sub, id],
      );
      const updated = await db.query(
        'UPDATE "AppIdentity" SET "authUserId"=$1 WHERE id=$2 AND "authUserId" IS NULL AND "authSwitchedAt" IS NULL RETURNING id',
        [id, a.id],
      );
      if (updated.rows.length !== 1) throw Error("Mapping changed");
      return "created";
    }
    for (const row of rows) {
      const status = await classify(row);
      totals[status] = (totals[status] ?? 0) + 1;
    }
    await db.query(apply ? "COMMIT" : "ROLLBACK");
    return totals;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  try {
    const mode = process.argv.slice(2);
    if (
      !process.env.DATABASE_URL ||
      mode.length > 1 ||
      (mode.length && mode[0] !== "--stage")
    )
      throw Error();
    const { issuer, users } = JSON.parse(readFileSync(0, "utf8"));
    if (!issuer || issuer !== process.env.AUTH0_ISSUER) throw Error();
    await client.connect();
    console.log(
      JSON.stringify(await stage(client, issuer, users, mode.length === 1)),
    );
  } catch {
    console.error(
      "Auth0 staging failed. Check the snapshot, issuer and database. Re-run dry before retrying.",
    );
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}
