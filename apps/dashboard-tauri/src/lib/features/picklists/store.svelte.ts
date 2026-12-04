import { picklistScores } from '#lib/features/picklists/scoring.ts';

export const picklistTeams = [114, 5940, 8033, 7426] as const;

interface Picklist {
	id: string;
	name: string;
	byline: string;
	teams: number[];
	weights: Record<string, number>;
	scores?: Record<number, number | undefined>;
	unlocked?: boolean;
	shared?: boolean;
}

export class PicklistsStore {
	picklists = $state<Picklist[]>(
		[
			[
				'dcmp-first',
				'DCMP 1st Pick',
				'Created by Collin C · Last edited 3s ago',
			],
			[
				'dcmp-second',
				'DCMP 2nd Pick',
				'Created by Jack S · Last edited 21m ago',
			],
			[
				'practice',
				'Pre-DCMP Practice',
				'Created by Collin C · Last edited 9d ago',
			],
			['sf-first', 'SF 1st Pick', 'Created by John R · Last edited 2m ago'],
		].map(([id, name, byline]) => ({
			id,
			name,
			byline,
			teams: [...picklistTeams],
			weights: {},
		})),
	);
	picklistId = $state('dcmp-first');
	picklistTeam = $state(8033);
	editingPicklist = $state(false);
	weights = $state<Record<string, number>>({});
	private nextPicklist = 1;

	get picklist() {
		return this.picklists.find((item) => item.id === this.picklistId);
	}

	addPicklist(name: string, duplicate = false) {
		const id = `picklist-${this.nextPicklist++}`;
		const current = this.picklist;
		this.picklists.push({
			id,
			name,
			byline: 'Created just now',
			teams: duplicate && current ? [...current.teams] : [...picklistTeams],
			weights:
				duplicate && current ? { ...current.weights } : { ...this.weights },
			unlocked: duplicate ? current?.unlocked : false,
			scores: duplicate && current?.scores ? { ...current.scores } : undefined,
		});
		this.picklistId = id;
		if (!duplicate) this.updateWeights(this.weights);
	}

	updateWeights(weights: Record<string, number>) {
		const current = this.picklist;
		if (!current) return;
		current.weights = { ...weights };
		current.scores = picklistScores(picklistTeams, weights);
		if (!current.unlocked) this.resetOrder();
	}

	resetOrder() {
		const current = this.picklist;
		if (!current) return;
		current.unlocked = false;
		current.teams = [...picklistTeams].sort(
			(left, right) =>
				(current.scores?.[right] ?? 0) - (current.scores?.[left] ?? 0),
		);
	}

	moveTeam(team: number, target: number) {
		const current = this.picklist;
		if (!current?.unlocked || team === target) return;
		const from = current.teams.indexOf(team),
			to = current.teams.indexOf(target);
		if (from < 0 || to < 0) return;
		current.teams.splice(from, 1);
		current.teams.splice(to, 0, team);
	}
}
