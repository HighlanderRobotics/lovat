export type SourceRule<T extends number | string> = { mode: 'INCLUDE' | 'EXCLUDE'; items: T[] };
export type SourceRules = {
  teamSourceRule: SourceRule<number>;
  tournamentSourceRule: SourceRule<string>;
};

export function includesSource<T extends number | string>(rule: SourceRule<T>, value: T) {
  return rule.items.includes(value) === (rule.mode === 'INCLUDE');
}

export function toggleSource<T extends number | string>(rule: SourceRule<T>, value: T): SourceRule<T> {
  return { ...rule, items: rule.items.includes(value) ? rule.items.filter(item => item !== value) : [...rule.items, value] };
}

export function sameSources<T extends number | string>(left: SourceRule<T>, right: SourceRule<T>) {
  if (left.mode !== right.mode) return false;
  const items = new Set(left.items);
  const others = new Set(right.items);
  return items.size === others.size && [...others].every(item => items.has(item));
}

export function describeSources<T extends number | string>(rule: SourceRule<T>, label: string, single: (value: T) => string) {
  const count = rule.items.length;
  if (rule.mode === 'EXCLUDE') return count ? 'All except ' + count + ' ' + label + (count === 1 ? '' : 's') : 'All';
  if (count === 1) return single(rule.items[0]);
  return count ? count + ' ' + label + 's' : 'None';
}
