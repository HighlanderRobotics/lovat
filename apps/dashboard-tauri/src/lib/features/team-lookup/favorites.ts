import { prefs } from '#lib/storage.ts';

const key = (account: string) => 'favorite-teams:' + account;

export function favoriteTeams(account: string): readonly number[] {
	return prefs.getJSON<number[]>(key(account)) ?? [];
}

export function setTeamFavorite(
	account: string,
	team: number,
	favorite: boolean,
) {
	const teams = new Set(favoriteTeams(account));
	if (favorite) teams.add(team);
	else teams.delete(team);
	prefs.setJSON(key(account), [...teams]);
}
