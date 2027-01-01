import type { MatchSummary, UserSummary } from '#lib/data/model.ts';

export const watchColors = {
	purple: '#bda6ff',
	cyan: '#84d8eb',
	yellow: '#f0d486',
	green: '#9bdca1',
	orange: '#f2ab89',
	pink: '#f1a8d9',
} as const;
export type WatchColor = keyof typeof watchColors;
export interface WatchGroup {
	id: string;
	name: string;
	color: WatchColor;
	teams: number[];
}
export const MAX_WATCH_GROUPS = 12;
function safeTeam(value: unknown): value is number {
	return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
export function localEventPartition(
	kind: 'api' | 'mock',
	user: UserSummary | undefined,
	event: string | undefined,
): string | null {
	if (!event) return null;
	if (kind === 'mock') return JSON.stringify(['demo', event]);
	if (!user?.email || !safeTeam(user.team)) return null;
	return JSON.stringify(['api', user.email, user.team, event]);
}
export function normalizeWatchGroups(value: unknown): WatchGroup[] {
	if (!Array.isArray(value)) return [];
	const ids = new Set<string>();
	return value
		.flatMap((group) => {
			if (
				!group ||
				typeof group.id !== 'string' ||
				!group.id ||
				ids.has(group.id) ||
				typeof group.name !== 'string' ||
				!group.name.trim() ||
				!Object.hasOwn(watchColors, group.color) ||
				!Array.isArray(group.teams)
			)
				return [];
			ids.add(group.id);
			return [
				{
					id: group.id,
					name: group.name.trim().slice(0, 40),
					color: group.color as WatchColor,
					teams: [...new Set<number>(group.teams.filter(safeTeam))].slice(
						0,
						300,
					),
				},
			];
		})
		.slice(0, MAX_WATCH_GROUPS);
}
export function matchingWatchGroups(
	match: MatchSummary,
	groups: readonly WatchGroup[],
) {
	const participants = new Set([...match.red, ...match.blue]);
	return groups.flatMap((group) => {
		const teams = group.teams.filter((number) => participants.has(number));
		return teams.length ? [{ ...group, teams }] : [];
	});
}
