import { createContext, useContext } from 'react';
import type { PredictionRequests } from '../../features/strategy/prediction-requests';
import type { LocalPicklist, PicklistKind, ScoredTeam } from '../../features/picklists/picklist-model';
import type { Tab } from './dashboard-tabs';
import type { Event, Match, Profile, Ranking, Team } from '../api';

export type Route =
  | { name: 'root'; tab: Tab }
  | { name: 'settings' | 'manage-team' | 'contact' | 'api-keys' | 'members' | 'promote' | 'data-source' | 'team-source' | 'tournament-source' | 'events' | 'profile' | 'rankings' | 'report-scanner' | 'export-data' | 'shifts' | 'scouting-alliance' | 'alliances' | 'predictor' | 'alliance-viewer' | 'predicted-rankings' | 'quick-board' | 'favorites' }
  | { name: 'legal' | 'third-party-licenses' }
  | { name: 'third-party-license'; id: string }
  | { name: 'member'; id: string }
  | { name: 'match' | 'match-strategy'; key: string }
  | { name: 'match-board'; key: string; phase?: string }
  | { name: 'report'; id: string; team: number; attribution?: string; matchLabel?: string }
  | { name: 'team'; number: number }
  | { name: 'metric' | 'breakdown'; number: number; path: string; groupLabel?: string; siblings?: { id: string; label: string }[] }
  | { name: 'scouters'; archived: boolean }
  | { name: 'scouter-profile'; id: string; archived: boolean }
  | { name: 'form-settings' | 'form-preview'; id: string }
  | { name: 'form-response'; form: string; response: string }
  | { name: 'form' | 'create-form' | 'strategy-plan' | 'shift-edit'; id?: string }
  | { name: 'schedule'; team?: number }
  | { name: 'picklist'; id: string; kind: PicklistKind }
  | { name: 'picklist-edit'; draft?: LocalPicklist }
  | { name: 'picklist-team'; title: string; number: number; score?: ScoredTeam };

type Load = { loading: boolean; error?: string; reload: () => void };
export type DashboardState = {
  profile: Profile;
  updateProfile: (profile: Profile) => void;
  event: Event | null;
  roster: Map<number, Team>;
  standings: Ranking[];
  matches: Match[];
  scheduleState: Load & { unconfirmed: boolean };
  matchTracker?: { active: boolean; busy: boolean; canStart: boolean; toggle: () => Promise<void> };
  predictionRequests: PredictionRequests;
  invalidatePredictions: () => void;
  rankingsState: Load;
  rosterState: Load;
  favorites: number[];
  formsRevision: number;
  reportFlags: Map<string, boolean>;
  invalidateForms: () => void;
  notice: (message: string, error?: boolean) => void;
  toggleFavorite: (number: number) => void;
  pickEvent: (event: Event) => void;
  signOut: () => void;
  go: (route: Route, options?: { replace?: boolean }) => void;
  back: () => void;
};
export const DashboardContext = createContext<DashboardState | null>(null);

export function useDashboard() {
  const value = useContext(DashboardContext);
  if (!value) throw new Error('Dashboard screens require a signed-in session.');
  return value;
}

export function teamSearch(teams: Iterable<Team>, query: string) {
  const search = query.trim().toLowerCase();
  return [...teams].filter(team => !search || String(team.number).includes(search) || team.name?.toLowerCase().includes(search));
}
