import { request } from './client';

export const allianceStations = ['R1', 'R2', 'R3', 'B1', 'B2', 'B3'] as const;
export type AllianceStation = typeof allianceStations[number];
export type PartnerShift = {
  teamNumber: number; startOrdinal: number; endOrdinal: number;
  slots: Record<AllianceStation, string[]>;
};
type Availability = { looking: boolean; note: string | null; contact: string | null };
export type AllianceTeam = Availability & { teamNumber: number; name: string; allianceId: string | null };
export type AllianceState = {
  ownTeamNumber: number;
  alliance: { id: string; members: number[] } | null;
  availability: Availability;
  teams: AllianceTeam[];
  pending: { id: string; allianceId: string; teamNumber: number; kind: 'invite' | 'request'; direction: 'incoming' | 'outgoing' }[];
  partnerShifts: PartnerShift[];
  coverage: { ordinal: number; stations: Record<AllianceStation, number[]> }[];
};

export type AllianceCommand =
  | { action: 'create' | 'leave' }
  | { action: 'availability'; looking: boolean; note: string; contact: string }
  | { action: 'invite'; teamNumber: number }
  | { action: 'request'; allianceId: string }
  | { action: 'accept' | 'decline'; pendingId: string };

const path = (event: string) => '/v1/manager/scoutingalliance?tournamentKey=' + encodeURIComponent(event);

export async function readScoutingAlliance(event: string, signal: AbortSignal) {
  return (await request<{ data: AllianceState }>(path(event), { signal })).data;
}

export async function changeScoutingAlliance(event: string, body: AllianceCommand, key: string) {
  return (await request<{ data: AllianceState }>(path(event), { method: 'POST', body, headers: { 'Idempotency-Key': key } })).data;
}
