type Pick = 'first' | 'second';
/** Display-only snapshot of the currently authorized picklist; never synced with a draft. */
export type DraftTeamContext = Record<
	number,
	{
		notes: { title: string; text: string }[];
		metrics: { title: string; value: string }[];
	}
>;
export type DraftAction =
	| { team: number; slot: 'captain' | Pick; alliance: number }
	| { team: number; slot: 'crossed' | 'declined' }
	| { slot: 'skip-first' | 'skip-second'; alliance: number };
export type DraftPlan = {
	baseline: number[];
	actions: DraftAction[];
	format?: 'serpentine';
	allianceCount?: number;
	allowDeclinedCaptains?: boolean;
	backups?: Record<Pick, number[]>;
};
export type DraftAlliance = {
	alliance: number;
	captain?: number;
	first?: number | 'skipped';
	second?: number | 'skipped';
};

export function newDraft(teams: readonly number[]): DraftPlan {
	return {
		baseline: [...new Set(teams)],
		actions: [],
		format: 'serpentine',
		allianceCount: 8,
	};
}

export function draftAlliances(plan: DraftPlan): DraftAlliance[] {
	const alliances: DraftAlliance[] = Array.from(
		{ length: plan.allianceCount ?? 8 },
		(_, i) => ({ alliance: i + 1 }),
	);
	for (const action of plan.actions) {
		if (!('alliance' in action)) continue;
		const row = alliances[action.alliance - 1];
		if (action.slot === 'skip-first') row.first = 'skipped';
		else if (action.slot === 'skip-second') row.second = 'skipped';
		else if ('team' in action) row[action.slot] = action.team;
	}
	return alliances;
}
export function draftTurn(plan: DraftPlan) {
	const rows = draftAlliances(plan);
	const setup = rows.find((row) => row.captain === undefined);
	if (plan.format === 'serpentine' && setup)
		return { slot: 'captain', ...setup } as const;
	const first = rows.find((row) => row.captain && row.first === undefined);
	if (first) return { slot: 'first', ...first } as const;
	const second = [...rows]
		.reverse()
		.find((row) => row.captain && row.second === undefined);
	if (second) return { slot: 'second', ...second } as const;
	return null;
}
export function draftStatus(plan: DraftPlan, team: number) {
	const action = [...plan.actions]
		.reverse()
		.find((item) => 'team' in item && item.team === team);
	if (!action) return 'Available';
	if (action.slot === 'crossed') return 'Crossed off';
	if (action.slot === 'declined') return 'Declined';
	return 'alliance' in action
		? `${action.slot === 'captain' ? 'Captain' : 'Picked'} · A${action.alliance}`
		: 'Available';
}
export function canRecord(plan: DraftPlan, action: DraftAction) {
	const skip = action.slot === 'skip-first' || action.slot === 'skip-second';
	if (skip === 'team' in action) return false;
	if (
		['captain', 'first', 'second', 'skip-first', 'skip-second'].includes(
			action.slot,
		) !==
		'alliance' in action
	)
		return false;
	if ('team' in action) {
		if (!Number.isSafeInteger(action.team) || action.team <= 0) return false;
		const status = draftStatus(plan, action.team);
		if (
			status !== 'Available' &&
			!(
				status === 'Declined' &&
				action.slot === 'captain' &&
				plan.allowDeclinedCaptains
			)
		)
			return false;
	}
	if (!('alliance' in action)) return true;
	if (
		!Number.isInteger(action.alliance) ||
		action.alliance < 1 ||
		action.alliance > (plan.allianceCount ?? 8)
	)
		return false;
	const row = draftAlliances(plan)[action.alliance - 1];
	const slot =
		action.slot === 'skip-first'
			? 'first'
			: action.slot === 'skip-second'
				? 'second'
				: action.slot;
	const turn = plan.format === 'serpentine' ? draftTurn(plan) : null;
	if (
		plan.format === 'serpentine' &&
		(turn?.alliance !== action.alliance || turn.slot !== slot)
	)
		return false;
	return (
		row[slot] === undefined &&
		(slot === 'captain' || !!row.captain) &&
		(slot !== 'second' || row.first !== undefined)
	);
}
export function recordDraft(plan: DraftPlan, action: DraftAction): DraftPlan {
	return canRecord(plan, action)
		? { ...plan, actions: [...plan.actions, action] }
		: plan;
}
export function undoDraft(plan: DraftPlan): DraftPlan {
	return { ...plan, actions: plan.actions.slice(0, -1) };
}
export function availableRanks(plan: DraftPlan, ranked: readonly number[]) {
	return new Map(
		ranked
			.filter((team) => draftStatus(plan, team) === 'Available')
			.map((team, i) => [team, i + 1]),
	);
}
export function parseDraft(
	value: unknown,
	teams: readonly number[],
	roster: readonly number[] | undefined,
): DraftPlan {
	if (!value || typeof value !== 'object') return newDraft(teams);
	const {
		baseline,
		actions,
		format,
		allowDeclinedCaptains,
		allianceCount,
		backups,
	} = value as Partial<DraftPlan>;
	const validTeam = (team: number) => Number.isSafeInteger(team) && team > 0;
	const allowed = roster ? new Set(roster) : null;
	if (
		!Array.isArray(baseline) ||
		!Array.isArray(actions) ||
		baseline.some((team) => !validTeam(team))
	)
		return newDraft(teams);
	let plan: DraftPlan = {
		baseline: [...new Set(baseline)],
		actions: [],
		...(format === 'serpentine' ? { format } : {}),
		...(allianceCount &&
		Number.isInteger(allianceCount) &&
		allianceCount >= 1 &&
		allianceCount <= 8
			? { allianceCount }
			: {}),
		...(allowDeclinedCaptains === true ? { allowDeclinedCaptains } : {}),
	};
	if (backups) {
		const clean = (values: unknown) =>
			Array.isArray(values)
				? [
						...new Set(
							values.filter(
								(number): number is number =>
									validTeam(number) && (!allowed || allowed.has(number)),
							),
						),
					].slice(0, 6)
				: [];
		plan.backups = {
			first: clean(backups.first),
			second: clean(backups.second),
		};
	}
	for (const action of actions) {
		if (
			!action ||
			typeof action !== 'object' ||
			![
				'captain',
				'first',
				'second',
				'crossed',
				'declined',
				'skip-first',
				'skip-second',
			].includes(action.slot) ||
			('team' in action && allowed && !allowed.has(action.team)) ||
			!canRecord(plan, action)
		)
			continue;
		plan = recordDraft(plan, action);
	}
	return plan;
}
