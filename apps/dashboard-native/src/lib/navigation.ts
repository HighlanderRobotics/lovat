import { createContext, useContext } from 'react';
import type { Tab } from '../components/ui';
import type { Event, Match, Profile, Ranking, Team } from './api';

export type Route =
  | { name: 'root'; tab: Tab }
  | { name: 'settings' | 'events' | 'profile' | 'rankings' | 'schedule' | 'scouting-schedule' | 'alliances' | 'predictor' | 'alliance-viewer' | 'predicted-rankings' | 'quick-board' | 'favorites' }
  | { name: 'match' | 'match-board'; key: string }
  | { name: 'report'; id: string; team: number; attribution?: string }
  | { name: 'team'; number: number }
  | { name: 'metric' | 'breakdown'; number: number; path: string }
  | { name: 'scouters'; archived: boolean }
  | { name: 'form' | 'create-form' | 'strategy-plan'; id?: string }
  | { name: 'picklist'; id: string; kind: 'manual' | 'weighted' };

type Load = { loading: boolean; error?: string; reload: () => void };
export type DashboardState = {
  profile: Profile;
  event: Event | null;
  roster: Map<number, Team>;
  standings: Ranking[];
  matches: Match[];
  scheduleState: Load;
  rankingsState: Load;
  rosterState: Load;
  favorites: number[];
  notice: (message: string, error?: boolean) => void;
  toggleFavorite: (number: number) => void;
  pickEvent: (event: Event) => void;
  signOut: () => void;
  go: (route: Route) => void;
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
