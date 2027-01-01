export type DraftAction =
	| { team: number; slot: 'captain' | 'first' | 'second'; alliance: number }
	| { team: number; slot: 'crossed' };
export type DraftPlan = { baseline: number[]; actions: DraftAction[] };
export type DraftAlliance = {
	alliance: number;
	captain?: number;
	first?: number;
	second?: number;
};

export function newDraft(teams: readonly number[]): DraftPlan {
	return { baseline: [...new Set(teams)], actions: [] };
}

export function draftAlliances(plan: DraftPlan): DraftAlliance[] {
	const alliances: DraftAlliance[] = Array.from({ length: 8 }, (_, i) => ({
		alliance: i + 1,
	}));
	for (const action of plan.actions) {
		if (action.slot !== 'crossed')
			alliances[action.alliance - 1][action.slot] = action.team;
	}
	return alliances;
}
export function draftStatus(plan: DraftPlan, team: number) {
	const action = plan.actions.find((item) => item.team === team);
	return !action
		? 'Available'
		: action.slot === 'crossed'
			? 'Crossed off'
			: `${action.slot === 'captain' ? 'Captain' : 'Picked'} · A${action.alliance}`;
}
export function canRecord(plan: DraftPlan, action: DraftAction) {
	if (
		!Number.isSafeInteger(action.team) ||
		action.team <= 0 ||
		plan.actions.some((item) => item.team === action.team)
	)
		return false;
	if (action.slot === 'crossed') return true;
	if (
		!Number.isInteger(action.alliance) ||
		action.alliance < 1 ||
		action.alliance > 8
	)
		return false;
	const alliance = draftAlliances(plan)[action.alliance - 1];
	return (
		!alliance[action.slot] &&
		(action.slot === 'captain' || !!alliance.captain) &&
		(action.slot !== 'second' || !!alliance.first)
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
	const unavailable = new Set(plan.actions.map(({ team }) => team));
	return new Map(
		ranked
			.filter((team) => !unavailable.has(team))
			.map((team, i) => [team, i + 1]),
	);
}
export function parseDraft(
	value: unknown,
	teams: readonly number[],
	roster: readonly number[] | undefined,
): DraftPlan {
	if (!value || typeof value !== 'object') return newDraft(teams);
	const { baseline, actions } = value as Partial<DraftPlan>;
	const allowed = roster ? new Set(roster) : null;
	if (
		!Array.isArray(baseline) ||
		!Array.isArray(actions) ||
		baseline.some((team) => !Number.isSafeInteger(team) || team <= 0)
	)
		return newDraft(teams);
	let plan = newDraft(baseline);
	for (const action of actions) {
		if (
			!action ||
			(allowed && !allowed.has(action.team)) ||
			!['captain', 'first', 'second', 'crossed'].includes(action.slot) ||
			!canRecord(plan, action)
		)
			continue;
		plan = recordDraft(plan, action);
	}
	return plan;
}
