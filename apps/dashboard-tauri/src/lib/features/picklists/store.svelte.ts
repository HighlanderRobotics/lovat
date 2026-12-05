import type { DashboardDataSource } from '#lib/data/source.ts';
import type { UserSummary } from '#lib/data/model.ts';
import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';
import {
	sharedPicklistsQuery,
	mutablePicklistsQuery,
	getSharedPicklist,
	getMutablePicklist,
	picklistAnalysisQuery,
	sharePicklist,
	updateMutablePicklist,
	type PicklistAnalysisTeam,
} from '#lib/api/endpoints.ts';
import { picklistWeights, picklistWeightNames } from '#lib/metrics.ts';
import { picklistScores } from '#lib/features/picklists/scoring.ts';

export const picklistTeams = [114, 5940, 8033, 7426] as const;

export interface Picklist {
	source?: 'shared' | 'mutable' | 'local';
	contributions?: PicklistAnalysisTeam[];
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
	loaded = $state(false);
	error = $state('');
	partition = '';
	context = '';
	async load(
		data: DashboardDataSource,
		user: UserSummary | undefined,
		eventId: string,
	) {
		const context = `${data.kind}:${user?.email ?? 'anonymous'}:${eventId}`;
		if (this.loaded && context === this.context) return;
		this.context = context;
		this.partition =
			data.kind === 'mock'
				? 'demo'
				: `${user?.team ?? 'none'}:${user?.email ?? 'anonymous'}`;
		const local = loadDraft<Picklist[]>(
			this.partition,
			'picklists',
			data.kind === 'mock' ? this.picklists : [],
		);
		this.picklists = Array.isArray(local) ? local : [];
		if (data.kind === 'api') {
			const [shared, mutable] = await Promise.all([
				sharedPicklistsQuery().fn(),
				mutablePicklistsQuery().fn(),
			]);
			if (context !== this.context) return;
			this.picklists = [
				...this.picklists.filter(
					(item) => !item.source || item.source === 'local',
				),
				...shared.map((item) => ({
					id: item.id,
					name: item.title,
					byline: item.author ?? 'Shared with team',
					teams: [],
					weights: {},
					source: 'shared' as const,
					shared: true,
				})),
				...mutable.map((item) => ({
					id: item.uuid,
					name: item.name,
					byline: item.author ?? 'Shared with team',
					teams: [],
					weights: {},
					source: 'mutable' as const,
					shared: true,
					unlocked: true,
				})),
			];
		}
		const selected = loadDraft(
			this.partition,
			'selected-picklist',
			this.picklistId,
		);
		if (this.picklists.some((item) => item.id === selected))
			this.picklistId = selected;
		await this.loadSelected(data);
		this.loaded = true;
	}
	async loadSelected(data: DashboardDataSource) {
		const current = this.picklist;
		if (!current) return;
		if (data.kind === 'api' && current.source === 'shared') {
			const record = await getSharedPicklist(current.id, picklistWeightNames);
			current.weights = Object.fromEntries(
				record.weights.map((item) => [item.localizedName, item.value]),
			);
			await this.analyze(data);
		} else if (data.kind === 'api' && current.source === 'mutable') {
			const record = await getMutablePicklist(current.id);
			current.teams = record.teams;
		}
	}
	async analyze(data: DashboardDataSource) {
		const current = this.picklist;
		if (!current) return;
		if (data.kind === 'mock') {
			this.updateWeights(current.weights);
			return;
		}
		const results = await picklistAnalysisQuery(
			[],
			picklistWeights.map((item) => ({
				...item,
				value: current.weights[item.localizedName] ?? 3,
			})),
		).fn();
		if (this.picklist?.id !== current.id) return;
		current.contributions = results;
		current.scores = Object.fromEntries(
			results.map((item) => [item.teamNumber, item.result]),
		);
		if (!current.unlocked)
			current.teams = results.map((item) => item.teamNumber);
	}
	persist() {
		saveDraft(this.partition, 'selected-picklist', this.picklistId);
		saveDraft(
			this.partition,
			'picklists',
			this.picklists.filter((item) => !item.source || item.source === 'local'),
		);
	}
	async share(data: DashboardDataSource, role: string | null | undefined) {
		if (role !== 'admin') throw new Error('Only an Admin can share picklists.');
		const current = this.picklist;
		if (!current) return;
		if (data.kind === 'api') {
			if (current.unlocked)
				throw new Error(
					'Sharing a converted manual draft is not available on this connection.',
				);
			await sharePicklist({
				id: current.id,
				title: current.name,
				weights: picklistWeights.map((item) => ({
					...item,
					value: current.weights[item.localizedName] ?? 3,
				})),
			});
		}
		current.shared = true;
		this.persist();
	}
	async saveOrder(data: DashboardDataSource, role: string | null | undefined) {
		if (role !== 'admin') throw new Error('Only an Admin can edit picklists.');
		const current = this.picklist;
		if (!current) return;
		if (data.kind === 'api' && current.source === 'mutable')
			await updateMutablePicklist({
				uuid: current.id,
				name: current.name,
				teams: current.teams,
			});
		else this.persist();
	}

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
			source: 'local',
			byline,
			teams: [...picklistTeams],
			weights: {},
		})),
	);
	picklistId = $state('dcmp-first');
	picklistTeam = $state(8033);
	editingPicklist = $state(false);
	weights = $state<Record<string, number>>({});

	get picklist() {
		return this.picklists.find((item) => item.id === this.picklistId);
	}

	addPicklist(name: string, duplicate = false) {
		const id = crypto.randomUUID();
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
		current.teams = [...current.teams].sort(
			(left, right) =>
				(current.scores?.[right] ?? -Infinity) -
					(current.scores?.[left] ?? -Infinity) || left - right,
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
