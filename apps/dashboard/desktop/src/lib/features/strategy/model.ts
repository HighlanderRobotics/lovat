export type Phase =
	'auto' | 'transition' | 'inactive' | 'active' | 'endgame' | 'teleop';
export interface Stroke {
	id: string;
	color: string;
	width: number;
	points: [number, number][];
}
export interface TeamMarker {
	team: number;
	x: number;
	y: number;
}
export interface StrategyPlan {
	markers?: Partial<Record<Phase, TeamMarker[]>>;
	id: string;
	eventId: string;
	matchKey: string | null;
	label: string;
	private: boolean;
	participants: number[];
	notes: Record<string, string>;
	boards: Record<'auto' | 'teleop' | 'endgame', Stroke[]> &
		Partial<Record<'transition' | 'inactive' | 'active', Stroke[]>>;
	updatedAt: string;
}
export function pointInField(
	x: number,
	y: number,
	left: number,
	top: number,
	width: number,
	height: number,
): [number, number] {
	return [
		Math.max(0, Math.min(1, (x - left) / Math.max(1, width))),
		Math.max(0, Math.min(1, (y - top) / Math.max(1, height))),
	];
}
export function validComposition(
	teams: (number | null)[],
	required: number,
): string | null {
	const chosen = teams.filter((team): team is number => team !== null);
	if (chosen.some((team) => !Number.isSafeInteger(team) || team < 1))
		return 'Choose valid team numbers.';
	if (new Set(chosen).size !== chosen.length)
		return 'A team can only occupy one station.';
	return chosen.length === required
		? null
		: 'Choose all participants to see a complete prediction.';
}
export function competitionRanks<T>(
	rows: T[],
	value: (row: T) => number,
): { row: T; rank: number }[] {
	let previous: number | undefined,
		rank = 0;
	return rows.map((row, index) => {
		const next = value(row);
		if (previous === undefined || next !== previous) rank = index + 1;
		previous = next;
		return { row, rank };
	});
}

/** The board is persisted in portrait coordinates. Wide screens rotate the displayed field counter-clockwise. */
export function displayBoardPoint(
	point: [number, number],
	landscape: boolean,
): [number, number] {
	return landscape ? [point[1], 1 - point[0]] : point;
}

/** Convert pointer or keyboard positions back to the shared persisted orientation. */
export function portraitBoardPoint(
	point: [number, number],
	landscape: boolean,
): [number, number] {
	return landscape ? [1 - point[1], point[0]] : point;
}
