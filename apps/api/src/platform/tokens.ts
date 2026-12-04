import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { digest, equal } from "./crypto.ts";
import { fail } from "./problem.ts";

export type AccessProof = {
  issuer: string;
  subject: string;
  clientId: string;
  token: string;
};
export type IdentityProof = {
  subject: string;
  authenticatedAt: Date;
  displayName: string;
  email?: string;
  emailVerified: boolean;
};
export interface Tokens {
  access(token: string): Promise<AccessProof>;
  identity(
    token: string,
    access: AccessProof,
    challenge: { nonceDigest: string; createdAt: Date },
  ): Promise<IdentityProof>;
}

export function createTokens(config: {
  issuer: string;
  audience: string;
  clients: readonly string[];
  jwksUrl?: string;
  key?: JWTVerifyGetKey;
  now?: () => Date;
}): Tokens {
  const key =
    config.key ??
    createRemoteJWKSet(
      new URL(config.jwksUrl ?? `${config.issuer}.well-known/jwks.json`),
      { timeoutDuration: 2000, cooldownDuration: 30000, cacheMaxAge: 600000 },
    );
  const verify = async (
    token: string,
    audience: string | readonly string[],
  ) => {
    try {
      const result = await jwtVerify(token, key, {
        issuer: config.issuer,
        audience: typeof audience === "string" ? audience : [...audience],
        algorithms: ["RS256"],
        requiredClaims: ["sub", "exp", "iat"],
        clockTolerance: 30,
        currentDate: config.now?.(),
      });
      if (
        !result.payload.sub ||
        result.payload.sub.length > 256 ||
        !Number.isSafeInteger(result.payload.iat) ||
        result.payload.iat! * 1000 >
          (config.now?.() ?? new Date()).getTime() + 30000
      )
        fail(401, "invalid_authentication_proof");
      return result.payload;
    } catch {
      return fail(401, "invalid_authentication_proof");
    }
  };
  return {
    async access(token) {
      const claims = await verify(token, config.audience);
      const clientId = claims.azp;
      if (typeof clientId !== "string" || !config.clients.includes(clientId))
        fail(401, "invalid_authentication_proof");
      return { issuer: config.issuer, subject: claims.sub!, clientId, token };
    },
    async identity(token, access, challenge) {
      const claims = await verify(token, access.clientId);
      if (
        claims.sub !== access.subject ||
        (claims.azp !== undefined && claims.azp !== access.clientId) ||
        (Array.isArray(claims.aud) &&
          claims.aud.length > 1 &&
          claims.azp !== access.clientId) ||
        typeof claims.nonce !== "string" ||
        !equal(digest(claims.nonce), challenge.nonceDigest)
      )
        fail(401, "invalid_authentication_proof");
      const now = config.now?.() ?? new Date();
      if (
        typeof claims.auth_time !== "number" ||
        !Number.isSafeInteger(claims.auth_time) ||
        claims.auth_time * 1000 < challenge.createdAt.getTime() - 30000 ||
        claims.auth_time * 1000 > now.getTime() + 30000 ||
        now.getTime() - claims.auth_time * 1000 > 330000
      )
        fail(401, "authentication_not_fresh");
      if (claims.at_hash !== undefined) {
        const { createHash } = await import("node:crypto");
        const expected = createHash("sha256")
          .update(access.token)
          .digest()
          .subarray(0, 16)
          .toString("base64url");
        if (
          typeof claims.at_hash !== "string" ||
          !equal(expected, claims.at_hash)
        )
          fail(401, "invalid_authentication_proof");
      }
      return {
        subject: claims.sub!,
        authenticatedAt: new Date(claims.auth_time * 1000),
        displayName:
          typeof claims.name === "string"
            ? claims.name.slice(0, 80)
            : "Lovat user",
        email: typeof claims.email === "string" ? claims.email : undefined,
        emailVerified: claims.email_verified === true,
      };
    },
  };
}
