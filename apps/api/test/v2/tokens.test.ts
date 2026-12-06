import { test, expect } from "bun:test";
import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from "jose";
import { createTokens } from "../../src/v2/platform/tokens.ts";
import { digest } from "../../src/v2/platform/crypto.ts";

test("real JWT verification binds issuer, audience, client, nonce and fresh auth_time", async () => {
  const pair = await generateKeyPair("RS256");
  const jwk = await exportJWK(pair.publicKey);
  const now = Math.floor(Date.now() / 1000);
  const verifier = createTokens({
    issuer: "https://identity.example.invalid/",
    audience: "https://api.lovat.app",
    clients: ["mobile"],
    key: createLocalJWKSet({ keys: [{ ...jwk, kid: "test", alg: "RS256" }] }),
  });
  const sign = (audience: string, claims: Record<string, unknown>) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: "RS256", kid: "test" })
      .setIssuer("https://identity.example.invalid/")
      .setAudience(audience)
      .setSubject("auth0|one")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(pair.privateKey);
  const access = await sign("https://api.lovat.app", { azp: "mobile" });
  const proof = await verifier.access(access);
  const challenge = {
    nonceDigest: digest("fresh-nonce"),
    createdAt: new Date(now * 1000),
  };
  const id = await sign("mobile", {
    nonce: "fresh-nonce",
    auth_time: now,
    name: "One",
    email_verified: true,
  });
  expect(
    (await verifier.identity(id, proof, challenge)).authenticatedAt.getTime(),
  ).toBe(now * 1000);
  await expect(verifier.access(id)).rejects.toThrow(
    "invalid_authentication_proof",
  );
  await expect(
    verifier.access(await sign("https://api.lovat.app", { azp: "foreign" })),
  ).rejects.toThrow("invalid_authentication_proof");
  await expect(
    verifier.identity(
      await sign("mobile", { nonce: "wrong", auth_time: now }),
      proof,
      challenge,
    ),
  ).rejects.toThrow("invalid_authentication_proof");
  await expect(
    verifier.identity(
      await sign("mobile", { nonce: "fresh-nonce", auth_time: now - 600 }),
      proof,
      challenge,
    ),
  ).rejects.toThrow("authentication_not_fresh");
  await expect(
    verifier.identity(
      await sign("mobile", { nonce: "fresh-nonce" }),
      proof,
      challenge,
    ),
  ).rejects.toThrow("authentication_not_fresh");
  await expect(
    verifier.identity(
      await sign("mobile", {
        nonce: "fresh-nonce",
        auth_time: now,
        at_hash: "invalid",
      }),
      proof,
      challenge,
    ),
  ).rejects.toThrow("invalid_authentication_proof");
});
