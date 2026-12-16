import type { Team } from '../../lib/api';
import type { ScoredTeam } from '../../features/picklists/picklist-model';

export type DesktopPicklistProps = {
  visible: number[];
  ordered: number[];
  roster: ReadonlyMap<number, Team>;
  scores: ReadonlyMap<number, ScoredTeam>;
  flags: Record<string, string>;
  openTeam: (number: number) => void;
  manual: boolean;
  edit?: {
    move?: (source: number, target: number) => void;
    remove?: (number: number) => void;
  };
};

// Desktop browsers get the semantic table; native keeps its existing list and drag gestures.
export const DesktopPicklistTable = Object.assign((_props: DesktopPicklistProps) => null, { available: false });
