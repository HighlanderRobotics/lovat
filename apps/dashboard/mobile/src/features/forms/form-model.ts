import {questionKinds, type QuestionDraft} from "@lovat/forms";
export const types = questionKinds;
export type Question = QuestionDraft & {id:string};
export type Response = { id: string; formId: string; version: number; tournamentKey?: string; team: number | null; match: string | null; alliance: 'red' | 'blue' | null; scouter: string; receivedAt: string; voided?: boolean; answers: Record<string, string | number | string[] | null>; questions: Question[] };
export type FormTarget = 'team' | 'match' | 'alliance';
export type FormShift = {
  id: string;
  name: string;
  start: number;
  end: number;
  level: 'qualification' | 'elimination';
  slots: Record<string, string[]>;
};
export type Form = {
  id: string;
  name: string;
  description: string;
  target: FormTarget;
  owner: string;
  questions: Question[];
  version: number;
  acceptResponses: boolean;
  committed: boolean;
  responses: Response[];
  eligibleScouterIds?: string[];
  assignments: Record<string, string[]>;
  shifts: FormShift[];
};
export type Template = {
  id: string;
  name: string;
  creator: string;
  target: FormTarget;
  version: number;
  questions: Question[];
};
export const targets: Record<FormTarget, { label: string; short: string; description: string }> = {
  team: { label: 'Team', short: 'Team', description: 'Typically used for pit scouting' },
  match: { label: 'Team in a match', short: 'Team-match', description: 'For observations about a single robot during a single match' },
  alliance: { label: 'Alliance in a match', short: 'Alliance-match', description: 'For observations about an alliance during a single match' },
};
