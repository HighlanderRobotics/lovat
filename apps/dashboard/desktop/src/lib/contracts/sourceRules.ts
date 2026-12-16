/**
 * Legacy-compatible source selection rules.
 *
 * Spec: docs/rewrite/api/conventions.md#source-rule-contracts and
 * architecture/legacy-compatibility.md. `EXCLUDE []` selects every authorized
 * source; `INCLUDE []` selects none. Rules filter authorized observations and
 * never grant access. Persisted rules keep their mode; they are never replaced
 * by a resolved ID array.
 */

export type SourceMode = 'INCLUDE' | 'EXCLUDE';

export interface SourceRule<T extends number | string> {
	mode: SourceMode;
	items: T[];
}

export type TeamSourceRule = SourceRule<number>;
export type TournamentSourceRule = SourceRule<string>;

export interface SourcePreferences {
	teamSourceRule: TeamSourceRule;
	tournamentSourceRule: TournamentSourceRule;
}

export const MAX_RULE_ITEMS = 1000;
export const MAX_TOURNAMENT_KEY_LENGTH = 128;

/** Default only for genuinely new preferences, never as recovery from corrupt data. */
export function defaultSourcePreferences(): SourcePreferences {
	return {
		teamSourceRule: { mode: 'EXCLUDE', items: [] },
		tournamentSourceRule: { mode: 'EXCLUDE', items: [] },
	};
}

export type RuleIssue =
	| 'not_object'
	| 'unknown_field'
	| 'invalid_mode'
	| 'items_not_array'
	| 'too_many_items'
	| 'invalid_item';

export type ParseResult<T> =
	{ ok: true; value: T } | { ok: false; issue: RuleIssue; path: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isTeamSelector(value: unknown): value is number {
	return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function isTournamentSelector(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		value.length > 0 &&
		value.length <= MAX_TOURNAMENT_KEY_LENGTH
	);
}

function parseRule<T extends number | string>(
	value: unknown,
	path: string,
	isItem: (item: unknown) => item is T,
	compare: (a: T, b: T) => number,
): ParseResult<SourceRule<T>> {
	if (!isPlainObject(value)) return { ok: false, issue: 'not_object', path };
	for (const key of Object.keys(value)) {
		if (key !== 'mode' && key !== 'items')
			return { ok: false, issue: 'unknown_field', path: `${path}/${key}` };
	}
	if (value.mode !== 'INCLUDE' && value.mode !== 'EXCLUDE')
		return { ok: false, issue: 'invalid_mode', path: `${path}/mode` };
	if (!Array.isArray(value.items))
		return { ok: false, issue: 'items_not_array', path: `${path}/items` };
	if (value.items.length > MAX_RULE_ITEMS)
		return { ok: false, issue: 'too_many_items', path: `${path}/items` };
	for (let i = 0; i < value.items.length; i++) {
		if (!isItem(value.items[i]))
			return { ok: false, issue: 'invalid_item', path: `${path}/items/${i}` };
	}
	return {
		ok: true,
		value: canonicalize(
			{ mode: value.mode, items: value.items as T[] },
			compare,
		),
	};
}

const numeric = (a: number, b: number) => a - b;
/** Locale-independent ordinal order with no case folding or whitespace rewriting. */
const ordinal = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function canonicalize<T extends number | string>(
	rule: SourceRule<T>,
	compare: (a: T, b: T) => number,
): SourceRule<T> {
	return { mode: rule.mode, items: [...new Set(rule.items)].sort(compare) };
}

export function parseTeamSourceRule(value: unknown, path = '/teamSourceRule') {
	return parseRule(value, path, isTeamSelector, numeric);
}

export function parseTournamentSourceRule(
	value: unknown,
	path = '/tournamentSourceRule',
) {
	return parseRule(value, path, isTournamentSelector, ordinal);
}

/** Fail closed: a missing or corrupt stored rule is an error, never `EXCLUDE []`. */
export function parseSourcePreferences(
	value: unknown,
): ParseResult<SourcePreferences> {
	if (!isPlainObject(value))
		return { ok: false, issue: 'not_object', path: '' };
	const team = parseTeamSourceRule(value.teamSourceRule);
	if (!team.ok) return team;
	const tournament = parseTournamentSourceRule(value.tournamentSourceRule);
	if (!tournament.ok) return tournament;
	return {
		ok: true,
		value: {
			teamSourceRule: team.value,
			tournamentSourceRule: tournament.value,
		},
	};
}

export function canonicalTeamRule(rule: TeamSourceRule): TeamSourceRule {
	return canonicalize(rule, numeric);
}

export function canonicalTournamentRule(
	rule: TournamentSourceRule,
): TournamentSourceRule {
	return canonicalize(rule, ordinal);
}

/** Stable key for hashing/caching. Mode is part of identity. */
export function sourceRuleKey(
	rule: SourceRule<number> | SourceRule<string>,
): string {
	const items =
		typeof rule.items[0] === 'number'
			? canonicalTeamRule(rule as TeamSourceRule).items
			: canonicalTournamentRule(rule as TournamentSourceRule).items;
	return `${rule.mode}:${JSON.stringify(items)}`;
}

export function sameRule(
	a: SourceRule<number> | SourceRule<string>,
	b: SourceRule<number> | SourceRule<string>,
): boolean {
	return sourceRuleKey(a) === sourceRuleKey(b);
}

/** One authorized source in the catalog: the legacy selector and its resolved opaque ID. */
export interface CatalogEntry<T extends number | string> {
	selector: T;
	id: string;
}

/**
 * Resolve a rule inside the already-authorized catalog. The catalog is the
 * authorization universe; selectors outside it contribute nothing (stale
 * selectors stay stored but grant nothing). `INCLUDE []` resolves to `[]`.
 */
export function resolveSourceRule<T extends number | string>(
	rule: SourceRule<T>,
	catalog: readonly CatalogEntry<T>[],
): string[] {
	const selected = new Set<T>(rule.items);
	const ids = catalog
		.filter(
			(entry) => (rule.mode === 'INCLUDE') === selected.has(entry.selector),
		)
		.map((entry) => entry.id);
	return [...new Set(ids)].sort(ordinal);
}

/** Existing source dialog presets; `THIS_TEAM` is the user's own source team. */
export type TeamSourcePreset =
	| { kind: 'ALL_TEAMS' }
	| { kind: 'THIS_TEAM' }
	| { kind: 'SPECIFIC_TEAMS'; teams: number[] };

export function teamRuleFromPreset(
	preset: TeamSourcePreset,
	ownTeam: number,
): TeamSourceRule {
	switch (preset.kind) {
		case 'ALL_TEAMS':
			return { mode: 'EXCLUDE', items: [] };
		case 'THIS_TEAM':
			return { mode: 'INCLUDE', items: [ownTeam] };
		case 'SPECIFIC_TEAMS':
			return canonicalTeamRule({ mode: 'INCLUDE', items: preset.teams });
	}
}

/** Display the preset a rule corresponds to without changing the stored rule. */
export function presetForTeamRule(
	rule: TeamSourceRule,
	ownTeam: number | null,
): TeamSourcePreset | null {
	if (rule.mode === 'EXCLUDE')
		return rule.items.length === 0 ? { kind: 'ALL_TEAMS' } : null;
	if (ownTeam != null && rule.items.length === 1 && rule.items[0] === ownTeam)
		return { kind: 'THIS_TEAM' };
	return { kind: 'SPECIFIC_TEAMS', teams: [...rule.items] };
}

/** Short, mode-preserving summary for settings rows. */
export function describeRule(
	rule: SourceRule<number> | SourceRule<string>,
	noun: string,
): string {
	const n = rule.items.length;
	const plural = (count: number) => `${count} ${noun}${count === 1 ? '' : 's'}`;
	if (rule.mode === 'EXCLUDE')
		return n === 0 ? `All ${noun}s` : `All except ${plural(n)}`;
	return n === 0 ? `No ${noun}s` : plural(n);
}
