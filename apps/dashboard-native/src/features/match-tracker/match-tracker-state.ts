import type { Event, Match } from '../../lib/api';

export type TrackerContent = {
  eventName: string; team: number; matchLabel: string;
  allianceName: 'Red' | 'Blue'; partners: string; opponents: string;
  confirmedCurrent: string | null;
};

export function nextTrackerMatch(event: Event, schedule: readonly Match[], team: number): TrackerContent | null {
  const eventMatches = schedule.filter(match => match.key.startsWith(event.key + '_') && !/_pm\d+$/i.test(match.key));
  const next = eventMatches.find(match => match.phase === 'Upcoming' &&
    [...match.red, ...match.blue].some(slot => slot.number === team));
  if (!next) return null;
  const red = next.red.some(slot => slot.number === team);
  const partners = (red ? next.red : next.blue).map(slot => slot.number).filter(number => number !== team && number > 0);
  const opponents = (red ? next.blue : next.red).map(slot => slot.number).filter(number => number > 0);
  return {
    eventName: event.name, team, matchLabel: next.label, allianceName: red ? 'Red' : 'Blue',
    partners: partners.join(' · '), opponents: opponents.join(' · '),
    confirmedCurrent: eventMatches.find(match => match.phase === 'In progress')?.label ?? null,
  };
}

export type TrackerTarget = {
  scope: string;
  // undefined means the selected event's schedule has not loaded; null means nothing remains to track.
  content: TrackerContent | null | undefined;
};
export type TrackerInstance = {
  getId(): string;
  update(content: TrackerContent, staleDate: Date): Promise<void>;
  end(policy: 'immediate'): Promise<void>;
};

type Ports = {
  instances: () => TrackerInstance[];
  start: (content: TrackerContent, staleDate: Date) => TrackerInstance;
  read: () => Promise<{ scope: string; id: string } | null>;
  write: (value: { scope: string; id: string } | null) => Promise<void>;
  now: () => number;
};
type Mode = 'sync' | 'start' | 'stop';

export class MatchTrackerController {
  private serial: Promise<unknown> = Promise.resolve();
  private ports: Ports;
  constructor(ports: Ports) { this.ports = ports; }
  run(target: TrackerTarget | null, mode: Mode = 'sync') {
    const next = this.serial.catch(() => {}).then(() => this.reconcile(target, mode));
    this.serial = next;
    return next;
  }
  private async reconcile(target: TrackerTarget | null, mode: Mode) {
    const instances = this.ports.instances();
    const record = await this.ports.read();
    const matching = record?.scope === target?.scope ? instances.find(instance => instance.getId() === record?.id) : undefined;
    const retain = !!target && mode !== 'stop' && target.content !== null;
    const obsolete = instances.filter(instance => !retain || instance !== matching);
    await Promise.all(obsolete.map(instance => instance.end('immediate')));
    if (!retain) {
      if (record) await this.ports.write(null);
      return false;
    }
    if (record && !matching) await this.ports.write(null);
    const staleDate = new Date(this.ports.now() + 5 * 60 * 1000);
    if (matching) {
      if (target.content) await matching.update(target.content, staleDate);
      return true;
    }
    // Restore and update existing activities, but never recreate a dismissed activity in the background.
    if (mode !== 'start' || !target.content) return false;
    const started = this.ports.start(target.content, staleDate);
    const id = started.getId();
    if (!id) return false;
    try { await this.ports.write({ scope: target.scope, id }); }
    catch (error) {
      await started.end('immediate').catch(() => {});
      throw error;
    }
    return true;
  }
}
