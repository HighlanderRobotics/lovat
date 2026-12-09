/** Pure coverage and assignment rules shared by the coverage page, stores and tests. */

export interface CoverageTarget {
	assignee: string;
	submitted?: boolean;
}

export const UNASSIGNED = 'Unassigned';

export type CoverageFilter = 'All' | 'Assigned' | 'Submitted' | 'Unassigned';
export const coverageFilters: readonly CoverageFilter[] = [
	'All',
	'Assigned',
	'Submitted',
	'Unassigned',
];

export interface Coverage {
	total: number;
	/** Targets with a scouter, whether or not they have submitted. */
	assigned: number;
	submitted: number;
	unassigned: number;
}

export function teamCoverage(targets: readonly CoverageTarget[]): Coverage {
	const assigned = targets.filter((t) => t.assignee !== UNASSIGNED).length;
	return {
		total: targets.length,
		assigned,
		submitted: targets.filter((t) => t.submitted).length,
		unassigned: targets.length - assigned,
	};
}

export type CoverageStatus = 'submitted' | 'assigned' | 'unassigned';

/** A submitted response wins over the assignment state. */
export function coverageStatus(target: CoverageTarget): CoverageStatus {
	return target.submitted
		? 'submitted'
		: target.assignee === UNASSIGNED
			? 'unassigned'
			: 'assigned';
}

export function matchesCoverageFilter(
	target: CoverageTarget,
	filter: CoverageFilter,
): boolean {
	switch (filter) {
		case 'All':
			return true;
		case 'Submitted':
			return !!target.submitted;
		case 'Assigned':
			return coverageStatus(target) === 'assigned';
		case 'Unassigned':
			return coverageStatus(target) === 'unassigned';
	}
}

/**
 * Fills unassigned targets without changing existing assignments. Each person's
 * total, including targets they already hold, stays within `limit`. Targets left
 * over when capacity runs out stay unassigned.
 */
export function autoAssign<T extends CoverageTarget>(
	targets: readonly T[],
	people: readonly string[],
	limit: number,
): T[] {
	const capacity = Math.max(1, Math.floor(limit));
	const load = new Map(people.map((person) => [person, 0]));
	for (const target of targets)
		if (load.has(target.assignee))
			load.set(target.assignee, load.get(target.assignee)! + 1);
	return targets.map((target) => {
		if (target.assignee !== UNASSIGNED || target.submitted) return target;
		let choice: string | undefined;
		for (const person of people) {
			const count = load.get(person)!;
			if (count < capacity && (!choice || count < load.get(choice)!))
				choice = person;
		}
		if (!choice) return target;
		load.set(choice, load.get(choice)! + 1);
		return { ...target, assignee: choice };
	});
}
