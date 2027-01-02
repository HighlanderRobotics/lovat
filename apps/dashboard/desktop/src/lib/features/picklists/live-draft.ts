type Pick = 'first' | 'second' | 'third';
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
	| { slot: 'skip-first' | 'skip-second' | 'skip-third'; alliance: number };
export type DraftPlan = {
	baseline: number[];
	actions: DraftAction[];
	format?: 'serpentine' | 'frc-sequential';
	qualificationOrder?: number[];
	allianceCount?: number;
	fourTeamAlliances?: boolean;
	allowDeclinedCaptains?: boolean;
	backups?: Record<'first' | 'second', number[]>;
};
export type DraftAlliance = {
	alliance: number;
	captain?: number;
	first?: number | 'skipped';
	second?: number | 'skipped';
	third?: number | 'skipped';
};

export function newDraft(
	teams: readonly number[],
	qualificationOrder?: readonly number[],
): DraftPlan {
	return {
		baseline: [...new Set(teams)],
		actions: [],
		format: 'frc-sequential',
		...(qualificationOrder?.length
			? { qualificationOrder: [...new Set(qualificationOrder)] }
			: {}),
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
		else if (action.slot === 'skip-third') row.third = 'skipped';
		else if ('team' in action) row[action.slot] = action.team;
	}
	return alliances;
}
export function draftTurn(plan: DraftPlan) {
	const rows = draftAlliances(plan);
	if (plan.format === 'frc-sequential') {
		for (const row of rows) {
			if (row.captain === undefined)
				return { slot: 'captain', ...row } as const;
			if (row.first === undefined) return { slot: 'first', ...row } as const;
		}
	}
	const setup = rows.find((row) => row.captain === undefined);
	if (plan.format === 'serpentine' && setup)
		return { slot: 'captain', ...setup } as const;
	const first = rows.find((row) => row.captain && row.first === undefined);
	if (first) return { slot: 'first', ...first } as const;
	const second = [...rows]
		.reverse()
		.find((row) => row.captain && row.second === undefined);
	if (second) return { slot: 'second', ...second } as const;
	if (plan.fourTeamAlliances) {
		const third = rows.find((row) => row.captain && row.third === undefined);
		if (third) return { slot: 'third', ...third } as const;
	}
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
/** Project unconfirmed captains from official qualification rank, never picklist order.
 * A team that declined while a prospective lead can still captain an alliance.
 */
export function projectedCaptains(plan: DraftPlan): Map<number, number> {
	if (plan.format !== 'frc-sequential' || !plan.qualificationOrder?.length)
		return new Map();
	const used = new Set<number>(),
		declined = new Set<number>(),
		eligible = new Set<number>();
	let confirmed = 0;
	const count = plan.allianceCount ?? 8;
	const candidates = () =>
		plan
			.qualificationOrder!.filter(
				(n) => !used.has(n) && (!declined.has(n) || eligible.has(n)),
			)
			.slice(0, count - confirmed);
	for (const action of plan.actions) {
		if (!('team' in action)) continue;
		if (action.slot === 'declined') {
			if (candidates().includes(action.team)) eligible.add(action.team);
			declined.add(action.team);
		} else {
			used.add(action.team);
			if (action.slot === 'captain') confirmed++;
		}
	}
	const remaining = candidates();
	return new Map(
		draftAlliances(plan)
			.filter((row) => row.captain === undefined)
			.flatMap((row, i) =>
				remaining[i] === undefined ? [] : [[row.alliance, remaining[i]]],
			),
	);
}
/** Confirm the on-clock lead only when a first pick is actually recorded. */
export function prepareDraftTurn(plan: DraftPlan): DraftPlan {
	const turn = draftTurn(plan);
	const candidate =
		turn?.slot === 'captain'
			? projectedCaptains(plan).get(turn.alliance)
			: undefined;
	return turn && candidate !== undefined
		? recordDraft(plan, {
				team: candidate,
				slot: 'captain',
				alliance: turn.alliance,
			})
		: plan;
}
export function canRecord(plan: DraftPlan, action: DraftAction) {
	const skip =
		action.slot === 'skip-first' ||
		action.slot === 'skip-second' ||
		action.slot === 'skip-third';
	if (
		(action.slot === 'third' || action.slot === 'skip-third') &&
		!plan.fourTeamAlliances
	)
		return false;
	if (skip === 'team' in action) return false;
	if (
		[
			'captain',
			'first',
			'second',
			'third',
			'skip-first',
			'skip-second',
			'skip-third',
		].includes(action.slot) !==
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
				(plan.format === 'frc-sequential' && plan.qualificationOrder?.length
					? projectedCaptains(plan).get(action.alliance) === action.team
					: plan.allowDeclinedCaptains)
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
				: action.slot === 'skip-third'
					? 'third'
					: action.slot;
	const turn = plan.format ? draftTurn(plan) : null;
	if (plan.format && (turn?.alliance !== action.alliance || turn.slot !== slot))
		return false;
	if (
		plan.format === 'frc-sequential' &&
		plan.qualificationOrder?.length &&
		'team' in action
	) {
		const order = plan.qualificationOrder;
		if (
			slot === 'captain' &&
			projectedCaptains(plan).get(action.alliance) !== action.team
		)
			return false;
		if (slot !== 'captain') {
			const captainRank = order.indexOf(row.captain ?? -1),
				teamRank = order.indexOf(action.team);
			if (captainRank >= 0 && (teamRank < 0 || teamRank <= captainRank))
				return false;
		}
	}
	return (
		row[slot] === undefined &&
		(slot === 'captain' || !!row.captain) &&
		(slot !== 'second' || row.first !== undefined) &&
		(slot !== 'third' || row.second !== undefined)
	);
}
export function recordDraft(plan: DraftPlan, action: DraftAction): DraftPlan {
	return canRecord(plan, action)
		? { ...plan, actions: [...plan.actions, action] }
		: plan;
}
export function undoDraft(plan: DraftPlan): DraftPlan {
	const last = plan.actions.at(-1),
		previous = plan.actions.at(-2);
	// In the ranked sequence a captain and their first accepted pick are one user action.
	const automaticCaptain =
		plan.format === 'frc-sequential' &&
		plan.qualificationOrder?.length &&
		last &&
		(last.slot === 'first' || last.slot === 'skip-first') &&
		previous?.slot === 'captain' &&
		previous.alliance === last.alliance;
	return {
		...plan,
		actions: plan.actions.slice(0, automaticCaptain ? -2 : -1),
	};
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
	qualificationOrder?: readonly number[],
): DraftPlan {
	if (!value || typeof value !== 'object')
		return newDraft(teams, qualificationOrder);
	const {
		baseline,
		actions,
		format,
		allowDeclinedCaptains,
		qualificationOrder: savedOrder,
		allianceCount,
		fourTeamAlliances,
		backups,
	} = value as Partial<DraftPlan>;
	const validTeam = (team: number) => Number.isSafeInteger(team) && team > 0;
	const allowed = roster ? new Set(roster) : null;
	if (
		!Array.isArray(baseline) ||
		!Array.isArray(actions) ||
		baseline.some((team) => !validTeam(team))
	)
		return newDraft(teams, qualificationOrder);
	let plan: DraftPlan = {
		baseline: [...new Set(baseline)],
		actions: [],
		...(format === 'serpentine' || format === 'frc-sequential'
			? { format }
			: {}),
		...(format === 'frc-sequential' &&
		Array.isArray(savedOrder) &&
		savedOrder.every((n) => validTeam(n) && (!allowed || allowed.has(n))) &&
		new Set(savedOrder).size === savedOrder.length
			? { qualificationOrder: [...savedOrder] }
			: {}),
		...(allianceCount &&
		Number.isInteger(allianceCount) &&
		allianceCount >= 1 &&
		allianceCount <= 8
			? { allianceCount }
			: {}),
		...(allowDeclinedCaptains === true ? { allowDeclinedCaptains } : {}),
		...(fourTeamAlliances === true ? { fourTeamAlliances } : {}),
	};
	if (
		!actions.length &&
		(format !== 'frc-sequential' || qualificationOrder?.length)
	) {
		plan = {
			...plan,
			...newDraft(plan.baseline, qualificationOrder ?? plan.qualificationOrder),
			allianceCount: plan.allianceCount ?? 8,
		};
	}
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
				'third',
				'crossed',
				'declined',
				'skip-first',
				'skip-second',
				'skip-third',
			].includes(action.slot) ||
			('team' in action && allowed && !allowed.has(action.team)) ||
			!canRecord(plan, action)
		)
			continue;
		plan = recordDraft(plan, action);
	}
	return plan;
}

/** A legacy captain-only practice board has not recorded any actual invitations.
 * Replace provisional assignments with the real rank sequence; callers archive the old board.
 */
export function upgradePracticeSetup(
	plan: DraftPlan,
	qualificationOrder?: readonly number[],
): DraftPlan {
	if (
		!qualificationOrder?.length ||
		!plan.actions.length ||
		(plan.format === 'frc-sequential' && plan.qualificationOrder?.length) ||
		!plan.actions.every((action) => action.slot === 'captain')
	)
		return plan;
	return {
		...newDraft(plan.baseline, qualificationOrder),
		allianceCount: plan.allianceCount ?? 8,
		...(plan.fourTeamAlliances ? { fourTeamAlliances: true } : {}),
		...(plan.backups ? { backups: plan.backups } : {}),
	};
}

/** Display ordering is independent of draft turn order and saved picklist order. */
export function orderDraftTeams(
	teams: readonly number[],
	qualificationOrder?: readonly number[],
): number[] {
	const rank = new Map((qualificationOrder ?? []).map((n, i) => [n, i]));
	return [...teams].sort(
		(a, b) => (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity) || 0,
	);
}
