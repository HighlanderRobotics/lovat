import { authOperations } from "./auth.js";
import { contactOperations } from "./contact.js";
import { eventsOperations } from "./events.js";
import { matchOperations } from "./matches.js";
import { membersOperations } from "./members.js";
import { onboardingOperations } from "./onboarding.js";
import { preferencesOperations } from "./preferences.js";
import { picklistOperations } from "./picklists.js";
import { profileOperations } from "./profile.js";
import { reportsOperations } from "./reports.js";
import { scoutingOperations } from "./scouting.js";
import { teamOperations } from "./team.js";
import { workspaceOperations } from "./workspace.js";
import { type Static, type TSchema } from "@sinclair/typebox";

export const operations = {
  ...authOperations,
  ...preferencesOperations,
  ...profileOperations,
  ...onboardingOperations,
  ...eventsOperations,
  ...teamOperations,
  ...membersOperations,
  ...contactOperations,
  ...reportsOperations,
  ...matchOperations,
  ...scoutingOperations,
  ...workspaceOperations,
  ...picklistOperations,
} as const;

export type OperationId = keyof typeof operations;

export type OperationOutput<K extends OperationId> = Static<
  (typeof operations)[K]["output"]
>;

export type OperationInput<K extends OperationId> =
  (typeof operations)[K] extends { input: infer T extends TSchema }
    ? Static<T>
    : never;
