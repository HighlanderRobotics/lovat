import type { TeamSwitchOption } from "@lovat/dashboard-core";
export type Team = { number: number; name: string; avatar?: string | null; displayNumber?: string; robotBuildId?: string; parentTeamNumber?: number };
export type Event = { key: string; name: string; location?: string; date?: string };
export type Person = { id: string; username: string | null; email: string; role: 'ANALYST' | 'SCOUTING_LEAD' | null };
export type Profile = Person & { team: { team: Team } | null; teamContext?: string; canLinkGoogle?: boolean; switchTeams?: TeamSwitchOption[] };
export type Ranking = Team & { rank: number | null; rankingPoints: number | null; matchesPlayed: number | null };
export type Scout = { uuid: string; name: string };
export type Slot = { number: number; scouters: { name: string; scouted: boolean }[]; externalReports: number };
export type Match = {
  key: string; label: string; number: number; qualification: boolean;
  phase: 'Completed' | 'In progress' | 'Upcoming'; scouted: boolean;
  red: Slot[]; blue: Slot[];
  scores?: Record<'red' | 'blue', { score: number | null; rankingBonuses?: boolean[]; fouls?: number; autoClimb?: number; climb?: number }>;
};
export type Resource<T> = { id: string; revision: string; deleted: boolean; value: T };
