// Tuple positions are a versioned Collection wire contract. Never reorder these.
export const eventActions = [
  "START_SCORING",
  "STOP_SCORING",
  "START_MATCH",
  "START_CAMPING",
  "STOP_CAMPING",
  "START_DEFENDING",
  "STOP_DEFENDING",
  "INTAKE",
  "OUTTAKE",
  "DISRUPT",
  "CROSS",
  "CLIMB",
  "START_FEEDING",
  "STOP_FEEDING",
] as const;
export const eventPositions = [
  "LEFT_TRENCH",
  "LEFT_BUMP",
  "HUB",
  "RIGHT_TRENCH",
  "RIGHT_BUMP",
  "NEUTRAL_ZONE",
  "DEPOT",
  "OUTPOST",
  "NONE",
] as const;
export const matchType = ["QUALIFICATION", "ELIMINATION", "PRACTICE"] as const;
export const robotRoles = [
  "CYCLING",
  "SCORING",
  "FEEDING",
  "DEFENDING",
  "IMMOBILE",
] as const;
export const mobility = ["TRENCH", "BUMP", "BOTH", "NONE"] as const;
export const climbPosition = ["SIDE", "MIDDLE"] as const;
export const climbSide = ["FRONT", "BACK"] as const;
export const beached = ["ON_FUEL", "ON_BUMP", "BOTH", "NEITHER"] as const;
export const feederTypes = ["CONTINUOUS", "STOP_TO_SHOOT", "DUMP"] as const;
export const intakeType = ["GROUND", "OUTPOST", "BOTH", "NEITHER"] as const;
export const autoClimb = ["NOT_ATTEMPTED", "FAILED", "SUCCEEDED"] as const;
export const endgameClimb = [
  "NOT_ATTEMPTED",
  "FAILED",
  "L1",
  "L2",
  "L3",
] as const;
export const quantityRequired = [
  "STOP_SCORING",
  "STOP_FEEDING",
] as const satisfies readonly (typeof eventActions)[number][];
export type EventAction = (typeof eventActions)[number];
export type EventPosition = (typeof eventPositions)[number];
export * from "./rules.js";

export const metrics = {
  rawLovatScore: { unit: "points", aliases: [] },
  rawAutoPoints: { unit: "points", aliases: [] },
  rawTeleopPoints: { unit: "points", aliases: [] },
  autoPoints: { unit: "points", aliases: [] },
  teleopPoints: { unit: "points", aliases: [] },
  endgamePoints: { unit: "points", aliases: [] },
  totalPoints: { unit: "points", aliases: [] },
  fuelPerSecond: { unit: "balls/second", aliases: ["scoringRate"] },
  feedingRate: { unit: "balls/second", aliases: [] },
  accuracy: { unit: "percent", aliases: [] },
  driverAbility: { unit: "rating", aliases: [] },
  defenseEffectiveness: { unit: "rating", aliases: [] },
  volleysPerMatch: { unit: "count", aliases: [] },
  feedsPerMatch: { unit: "count", aliases: [] },
  contactDefenseTime: { unit: "seconds", aliases: [] },
  campingDefenseTime: { unit: "seconds", aliases: [] },
  timeFeeding: { unit: "seconds", aliases: [] },
  totalDefenseTime: { unit: "seconds", aliases: [] },
  totalFuelOutputted: { unit: "balls", aliases: ["totalFuelThroughput"] },
  totalBallThroughput: { unit: "balls", aliases: ["totalBallThroughPut"] },
  totalBallsFed: { unit: "balls", aliases: ["totalFuelFed"] },
  outpostIntakes: { unit: "count", aliases: [] },
  autoClimbStartTime: { unit: "secondsRemaining", aliases: [] },
  l1StartTime: { unit: "secondsRemaining", aliases: [] },
  l2StartTime: { unit: "secondsRemaining", aliases: [] },
  l3StartTime: { unit: "secondsRemaining", aliases: [] },
  robotRole: { unit: "proportion", aliases: [] },
  feederType: { unit: "proportion", aliases: [] },
  fieldTraversal: { unit: "proportion", aliases: [] },
  climbResult: { unit: "proportion", aliases: [] },
  beached: { unit: "proportion", aliases: [] },
  scoresWhileMoving: { unit: "proportion", aliases: [] },
  disrupts: { unit: "proportion", aliases: [] },
  autoClimb: { unit: "proportion", aliases: [] },
  intakeType: { unit: "proportion", aliases: [] },
} as const;
export type MetricId = keyof typeof metrics;
export const metricPrecision = 2;

export enum MatchEventType {
  StartScoring,
  StopScoring,
  StartMatch,
  StartCamping,
  StopCamping,
  StartDefending,
  StopDefending,
  Intake,
  Outtake,
  Disrupt,
  Cross,
  Climb,
  StartFeeding,
  StopFeeding,
}

export enum MatchEventPosition {
  LeftTrench,
  LeftBump,
  Hub,
  RightTrench,
  RightBump,
  NeutralZone,
  Depot,
  Outpost,
  None,
}
