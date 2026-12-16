export type ScheduleFilter = 'All' | 'Qualifiers' | 'Eliminations';

export function includesScheduleMatch(filter: ScheduleFilter, key: string) {
  const type = /_(qm|em|pm)\d+$/i.exec(key)?.[1]?.toLowerCase();
  return filter === 'All' || (filter === 'Qualifiers' ? type === 'qm' : type === 'em');
}
