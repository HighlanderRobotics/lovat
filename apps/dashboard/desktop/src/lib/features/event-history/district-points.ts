export interface Points {
	qual_points: number;
	alliance_points: number;
	elim_points: number;
	award_points: number;
	total: number;
}
export interface DistrictRanking {
	team_key: string;
	rank: number;
	rookie_bonus: number;
	point_total: number;
	adjustments?: number;
	other_bonus?: number;
	event_points: (Points & { event_key: string; district_cmp: boolean })[];
}
interface Advancement {
	teams: Record<
		string,
		{ dcmp: boolean; cmp: boolean; cmp_qualification?: string | null }
	> | null;
	cutoffs: {
		dcmp_original: number;
		dcmp_effective: number;
		dcmp_declines: string[];
		cmp_original: number;
		cmp_effective: number;
		cmp_declines: string[];
		cmp_qualification?: Record<string, string>;
	} | null;
}
export interface DistrictPointsSnapshot {
	eventKey: string;
	event: {
		points: { points: Record<string, Points> } | null;
		updatedAt: string | null;
	};
	district: {
		key: string;
		name: string;
		seasonYear: number;
		rankings: DistrictRanking[] | null;
		rankingsUpdatedAt: string | null;
		advancement: Advancement | null;
		advancementUpdatedAt: string | null;
	} | null;
}

export function qualification(
	advancement: Advancement | null,
	team: string,
	championship: 'dcmp' | 'cmp',
) {
	if (
		advancement?.cutoffs?.[
			championship === 'dcmp' ? 'dcmp_declines' : 'cmp_declines'
		].includes(team)
	)
		return 'Declined';
	const entry = advancement?.teams?.[team];
	if (championship === 'cmp') {
		const method =
			entry?.cmp_qualification ??
			advancement?.cutoffs?.cmp_qualification?.[team];
		if (method) return 'Qualified: ' + method.replaceAll('_', ' ');
	}
	return entry?.[championship] === true
		? 'Qualified'
		: entry?.[championship] === false
			? 'Not marked qualified'
			: 'Unavailable';
}

export function cutoffLabel(rank: number | undefined) {
	return Number.isSafeInteger(rank) && rank! > 0 ? '#' + rank : 'Unavailable';
}

export function districtRankingRows(
	snapshot: DistrictPointsSnapshot,
	team: string,
) {
	return (snapshot.district?.rankings ?? [])
		.filter((row) => !team.trim() || row.team_key === 'frc' + team.trim())
		.slice()
		.sort((a, b) => a.rank - b.rank);
}
