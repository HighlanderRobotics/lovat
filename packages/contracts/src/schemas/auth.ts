import { Id, Role, Timestamp } from "./common.js";
import { Preferences } from "./preferences.js";
import { type Static, Type } from "@sinclair/typebox";

export const Installation = Type.Object(
  {
    id: Type.String({ minLength: 16, maxLength: 128 }),
    platform: Type.Union([
      Type.Literal("ios"),
      Type.Literal("android"),
      Type.Literal("web"),
      Type.Literal("windows"),
      Type.Literal("macos"),
      Type.Literal("linux"),
    ]),
    appVersion: Type.String({ minLength: 1, maxLength: 40 }),
    label: Type.Optional(Type.String({ minLength: 1, maxLength: 80 })),
  },
  { additionalProperties: false },
);

export const SessionSummary = Type.Object(
  {
    id: Id,
    installation: Installation,
    createdAt: Timestamp,
    authenticatedAt: Timestamp,
    lastSeenAt: Timestamp,
    idleExpiresAt: Timestamp,
    absoluteExpiresAt: Timestamp,
    current: Type.Boolean(),
    status: Type.Union([
      Type.Literal("active"),
      Type.Literal("revoked"),
      Type.Literal("expired"),
    ]),
  },
  { additionalProperties: false },
);

export type SessionSummary = Static<typeof SessionSummary>;

export const AccountState = Type.Union([
  Type.Literal("profileRequired"),
  Type.Literal("ready"),
  Type.Literal("membershipRequired"),
  Type.Literal("verificationRequired"),
  Type.Literal("sourceIntroRequired"),
]);

export const TeamChoice = Type.Union([
  Type.Literal("undecided"),
  Type.Literal("skipped"),
  Type.Literal("joined"),
]);

export const Onboarding = Type.Object(
  {
    teamChoice: TeamChoice,
    pendingClaimId: Type.Union([Id, Type.Null()]),
    sourceIntroCompleted: Type.Boolean(),
  },
  { additionalProperties: false },
);

export const ChallengeInput = Type.Object(
  {
    clientId: Type.String({ minLength: 1, maxLength: 128 }),
    installationId: Type.String({ minLength: 16, maxLength: 128 }),
  },
  { additionalProperties: false },
);

export const Challenge = Type.Object(
  { challengeId: Id, nonce: Type.String(), expiresAt: Timestamp },
  { additionalProperties: false },
);

export const RegistrationInput = Type.Object(
  {
    challengeId: Id,
    idToken: Type.String({ minLength: 1, maxLength: 24576 }),
    installation: Installation,
  },
  { additionalProperties: false },
);

export const Registration = Type.Object(
  {
    session: SessionSummary,
    sessionToken: Type.Union([Type.String(), Type.Null()]),
    credentialDelivery: Type.Union([
      Type.Literal("issued"),
      Type.Literal("unavailable_on_replay"),
    ]),
    next: AccountState,
  },
  { additionalProperties: false },
);

export const Revocation = Type.Object(
  {
    localRevoked: Type.Literal(true),
    providerRevocation: Type.Union([
      Type.Literal("complete"),
      Type.Literal("pending"),
      Type.Literal("unsupported"),
    ]),
  },
  { additionalProperties: false },
);

export const Bootstrap = Type.Object(
  {
    user: Type.Object(
      {
        id: Id,
        displayName: Type.Union([Type.String(), Type.Null()]),
        displayNameConfirmed: Type.Boolean(),
        emailVerified: Type.Boolean(),
      },
      { additionalProperties: false },
    ),
    accountState: AccountState,
    onboarding: Onboarding,
    session: SessionSummary,
    workspace: Type.Union([
      Type.Object(
        {
          id: Id,
          name: Type.String(),
          teamNumber: Type.Union([Type.Integer(), Type.Null()]),
        },
        { additionalProperties: false },
      ),
      Type.Null(),
    ]),
    role: Type.Union([Role, Type.Null()]),
    capabilities: Type.Array(Type.String()),
    authorizationRevision: Id,
    preferences: Type.Union([Preferences, Type.Null()]),
    serverTime: Timestamp,
  },
  { additionalProperties: false },
);
