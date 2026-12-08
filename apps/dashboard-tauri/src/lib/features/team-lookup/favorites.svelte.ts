import { prefs } from '#lib/storage.ts';

export const favoriteStoragePrefix = 'favorite-teams:';
const key = (account: string) => favoriteStoragePrefix + account;
const changes = $state<Record<string, number[]>>({});

export function favoriteTeams(account: string): readonly number[] {
	return changes[account] ?? prefs.getJSON<number[]>(key(account)) ?? [];
}

export function setTeamFavorite(
	account: string,
	team: number,
	favorite: boolean,
) {
	const teams = new Set(favoriteTeams(account));
	if (favorite) teams.add(team);
	else teams.delete(team);
	const next = [...teams];
	prefs.setJSON(key(account), next);
	changes[account] = next;
}
