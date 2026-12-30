import { MatchEventPosition } from "@lovat/games/2026";
export { MatchEventPosition } from "@lovat/games/2026";
export const startingPositions = {
  LeftTrench: MatchEventPosition.LeftTrench,
  LeftBump: MatchEventPosition.LeftBump,
  Hub: MatchEventPosition.Hub,
  RightBump: MatchEventPosition.RightBump,
  RightTrench: MatchEventPosition.RightTrench,
} as const satisfies Record<string, MatchEventPosition>;
