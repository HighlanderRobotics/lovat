import { moveTeam as moveTeamTo } from '@lovat/dashboard-core';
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
import { emptyPicklistWeights } from '#lib/picklists.ts';
import {
	listWorkspaces,
	readWorkspace,
	type AccessLevel,
} from './workspace/collaboration.ts';
import { selectedCustomWeights } from './custom-form-metrics.ts';
import { normalizePicklistIcon, type PicklistIcon } from './icons.ts';
import {
	picklistScores,
	rankedPicklistTeams,
} from '#lib/features/picklists/scoring.ts';

export const picklistTeams = [114, 5940, 8033, 7426] as const;

export interface Picklist {
	source?: 'shared' | 'mutable' | 'local' | 'workspace';
	access?: AccessLevel;
	canShare?: boolean;
	eventId?: string | null;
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

type WeightedRankings = Pick<Picklist, 'teams' | 'contributions'> & {
	scores: NonNullable<Picklist['scores']>;
};

export class PicklistsStore {
	loaded = $state(false);
	error = $state('');
	partition = $state('');
	context = '';
	activeEventId = '';
	recentPicklistIds = $state<string[]>([]);
	icons = $state<Record<string, PicklistIcon>>({});
	iconFor(id: string) {
		return normalizePicklistIcon(this.icons[id]);
	}
	setIcon(id: string, icon: PicklistIcon) {
		if (!this.partition || !this.picklists.some((p) => p.id === id)) return;
		this.icons = { ...this.icons, [id]: normalizePicklistIcon(icon) };
		saveDraft(this.partition, 'picklist-icons', this.icons);
	}
	recordOpened(id: string) {
		if (
			!this.partition ||
			!this.loaded ||
			!this.picklists.some(
				(p) => p.id === id && this.availableAtEvent(p, this.activeEventId),
			)
		)
			return;
		const next = [
			id,
			...this.recentPicklistIds.filter((other) => other !== id),
		].slice(0, 3);
		if (next.join(',') === this.recentPicklistIds.join(',')) return;
		this.recentPicklistIds = next;
		saveDraft(this.partition, 'recent-picklists', next);
	}
	get recentPicklists() {
		return this.recentPicklistIds
			.flatMap((id) => {
				const item = this.picklists.find(
					(p) => p.id === id && this.availableAtEvent(p, this.activeEventId),
				);
				return item ? [{ id, name: item.name, icon: this.iconFor(id) }] : [];
			})
			.slice(0, 3);
	}
	scopeMatches(
		kind: DashboardDataSource['kind'],
		user: UserSummary | undefined,
		eventId: string | undefined,
	) {
		if (!this.loaded || !user || !eventId) return false;
		const partition =
			kind === 'mock'
				? 'demo'
				: `${user.team ?? 'none'}:${user.email ?? 'anonymous'}`;
		return (
			this.partition === partition &&
			this.activeEventId === eventId &&
			this.context ===
				`${kind}:${user.team ?? 'none'}:${user.email ?? 'anonymous'}:${eventId}`
		);
	}
	visibleRecentPicklists(
		kind: DashboardDataSource['kind'],
		user: UserSummary | undefined,
		eventId: string | undefined,
	) {
		return this.scopeMatches(kind, user, eventId) ? this.recentPicklists : [];
	}
	async load(
		data: DashboardDataSource,
		user: UserSummary | undefined,
		eventId: string,
	) {
		const context = `${data.kind}:${user?.team ?? 'none'}:${user?.email ?? 'anonymous'}:${eventId}`;
		if (this.loaded && context === this.context) return;
		this.loaded = false;
		this.context = context;
		this.activeEventId = eventId;
		this.partition =
			data.kind === 'mock'
				? 'demo'
				: `${user?.team ?? 'none'}:${user?.email ?? 'anonymous'}`;
		const recent = loadDraft<unknown>(this.partition, 'recent-picklists', []);
		this.recentPicklistIds = Array.isArray(recent)
			? [
					...new Set(
						recent.filter((id): id is string => typeof id === 'string'),
					),
				].slice(0, 3)
			: [];
		const icons = loadDraft<Record<string, PicklistIcon>>(
			this.partition,
			'picklist-icons',
			{},
		);
		this.icons =
			icons && typeof icons === 'object' && !Array.isArray(icons) ? icons : {};
		const local = loadDraft<Picklist[]>(
			this.partition,
			'picklists',
			data.kind === 'mock' ? this.picklists : [],
		);
		this.picklists = Array.isArray(local) ? local : [];
		if (data.kind === 'api') {
			const [shared, mutable, workspaces] = await Promise.all([
				sharedPicklistsQuery().fn(),
				mutablePicklistsQuery().fn(),
				listWorkspaces(eventId).catch(() => []),
			]);
			if (context !== this.context) return;
			this.picklists = [
				...this.picklists.filter(
					(item) => !item.source || item.source === 'local',
				),
				...shared
					.filter((item) => !workspaces.some((w) => w.value.listId === item.id))
					.map((item) => ({
						id: item.id,
						name: item.title,
						byline: item.author ?? 'Shared with team',
						teams: [],
						weights: {},
						source: 'shared' as const,
						shared: true,
					})),
				...mutable
					.filter(
						(item) => !workspaces.some((w) => w.value.listId === item.uuid),
					)
					.map((item) => ({
						id: item.uuid,
						eventId: item.tournamentKey,
						name: item.name,
						byline: item.author ?? 'Shared with team',
						teams: [],
						weights: {},
						source: 'mutable' as const,
						shared: true,
						unlocked: true,
					})),
				...workspaces.map(({ value, access, canShare }) => ({
					access,
					canShare,
					id: value.listId,
					eventId: value.eventId,
					source: 'workspace' as const,
					name: value.name,
					byline: 'Shared workspace',
					teams: value.teams,
					weights: {},
					shared: true,
					unlocked: value.mode === 'manual',
				})),
			];
			const ids = new Set(workspaces.map((w) => w.value.listId));
			this.picklists = this.picklists.filter(
				(p) => p.source === 'workspace' || !ids.has(p.id),
			);
		}
		const selected = loadDraft(
			this.partition,
			'selected-picklist',
			this.picklistId,
		);
		if (
			this.picklists.some(
				(item) => item.id === selected && this.availableAtEvent(item, eventId),
			)
		)
			this.picklistId = selected;
		else
			this.picklistId =
				this.picklists.find((item) => this.availableAtEvent(item, eventId))
					?.id ?? '';
		try {
			await this.loadSelected(data);
		} catch (error) {
			if (
				!this.picklist ||
				!selectedCustomWeights(this.picklist.weights).length
			)
				throw error;
			this.picklist.scores = {};
			this.picklist.contributions = undefined;
			this.picklistId = '';
		}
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
		} else if (data.kind === 'mock') {
			this.applyRankings(
				current,
				await this.getWeightedRankings(data, current.weights),
			);
		} else if (selectedCustomWeights(current.weights).length) {
			if (current.eventId !== this.activeEventId)
				throw new Error(
					'Open this custom-weight picklist at its original event.',
				);
			await this.analyze(data);
		} else if (!current.unlocked && current.scores) {
			current.teams = rankedPicklistTeams(current.teams, current.scores);
		}
	}
	availableAtEvent(item: Picklist, eventId: string | undefined) {
		return (
			item.access !== 'none' &&
			(item.source !== 'workspace' || item.eventId === eventId) &&
			(!selectedCustomWeights(item.weights).length ||
				(!!eventId && eventId === item.eventId))
		);
	}
	canCompare(item: Picklist, eventId: string | undefined) {
		if (!eventId || !this.partition || !this.availableAtEvent(item, eventId))
			return false;
		return item.source !== 'mutable'
			? !item.eventId || item.eventId === eventId
			: item.eventId === eventId;
	}
	async comparisonOrder(
		data: DashboardDataSource,
		id: string,
		eventId: string | undefined,
	): Promise<number[]> {
		const item = this.picklists.find((candidate) => candidate.id === id);
		if (!item || !this.canCompare(item, eventId))
			throw new Error(
				'Picklist is not available for comparison at this event.',
			);
		const context = this.context;
		const partition = this.partition;
		let teams: number[];
		if (data.kind === 'api' && item.source === 'workspace') {
			const resource = await readWorkspace(eventId + ':' + item.id);
			if (!resource) throw new Error('Shared workspace unavailable.');
			teams = resource.value.teams;
		} else if (data.kind === 'api' && item.source === 'mutable') {
			const record = await getMutablePicklist(id);
			if (record.tournamentKey !== eventId)
				throw new Error('Picklist is not from this event.');
			teams = record.teams;
		} else if (data.kind === 'api' && item.source === 'shared') {
			const record = await getSharedPicklist(id, picklistWeightNames);
			const weights = Object.fromEntries(
				record.weights.map((weight) => [weight.localizedName, weight.value]),
			);
			if (context !== this.context || partition !== this.partition)
				throw new Error('Workspace changed.');
			teams = (await this.getWeightedRankings(data, weights)).teams;
		} else if (!item.unlocked && data.kind === 'mock') {
			teams = (await this.getWeightedRankings(data, item.weights)).teams;
		} else {
			teams = item.teams;
		}
		if (context !== this.context || partition !== this.partition)
			throw new Error('Workspace changed.');
		return [...teams];
	}
	async getWeightedRankings(
		data: DashboardDataSource,
		weights: Readonly<Record<string, number>>,
	): Promise<WeightedRankings> {
		if (data.kind === 'mock') {
			const scores = picklistScores(picklistTeams, weights);
			return { scores, teams: rankedPicklistTeams(picklistTeams, scores) };
		}
		const standard = picklistWeights.map((item) => ({
			...item,
			value: weights[item.localizedName] ?? 3,
		}));
		const custom = selectedCustomWeights(weights);
		const query = custom.length
			? picklistAnalysisQuery([], standard, custom)
			: picklistAnalysisQuery([], standard);
		const results = await query.fn();
		const scores = Object.fromEntries(
			results.map((item) => [
				item.teamNumber,
				item.hasCompleteScore === false ? undefined : item.result,
			]),
		);
		return {
			contributions: results,
			scores,
			teams: rankedPicklistTeams(
				results.map((item) => item.teamNumber),
				scores,
			),
		};
	}
	applyRankings(current: Picklist, rankings: WeightedRankings) {
		current.contributions = rankings.contributions;
		current.scores = rankings.scores;
		if (!current.unlocked) current.teams = [...rankings.teams];
	}
	async analyze(data: DashboardDataSource) {
		const current = this.picklist;
		if (!current) return;
		const rankings = await this.getWeightedRankings(data, current.weights);
		if (this.picklist === current) this.applyRankings(current, rankings);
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
			if (selectedCustomWeights(current.weights).length)
				throw new Error(
					'Custom-weight picklists are local to this device. Older shared picklist clients cannot preserve these weights.',
				);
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
			eventId: this.activeEventId || undefined,
			source: 'local',
			byline,
			teams: [...picklistTeams],
			weights: {},
		})),
	);
	picklistId = $state('dcmp-first');
	picklistTeam = $state(8033);
	editingPicklist = $state(false);
	weights = $state<Record<string, number>>(emptyPicklistWeights());

	get picklist() {
		return this.picklists.find((item) => item.id === this.picklistId);
	}

	canDeleteLocal(id: string) {
		const item = this.picklists.find((p) => p.id === id);
		return !!item && !item.shared && (!item.source || item.source === 'local');
	}
	deleteLocal(id: string) {
		if (!this.canDeleteLocal(id)) return false;
		this.picklists = this.picklists.filter((p) => p.id !== id);
		this.recentPicklistIds = this.recentPicklistIds.filter((p) => p !== id);
		const icons = { ...this.icons };
		delete icons[id];
		this.icons = icons;
		saveDraft(this.partition, 'recent-picklists', this.recentPicklistIds);
		saveDraft(this.partition, 'picklist-icons', this.icons);
		if (this.picklistId === id)
			this.picklistId =
				this.picklists.find((p) => this.availableAtEvent(p, this.activeEventId))
					?.id ?? '';
		this.persist();
		return true;
	}
	addPicklist(name: string, duplicate = false, rankings?: WeightedRankings) {
		const id = crypto.randomUUID();
		const current = this.picklist;
		this.picklists.push({
			id,
			name,
			eventId: this.activeEventId || undefined,
			source: 'local',
			byline: 'Created just now',
			teams:
				duplicate && current
					? [...current.teams]
					: [...(rankings?.teams ?? picklistTeams)],
			weights:
				duplicate && current ? { ...current.weights } : { ...this.weights },
			unlocked: duplicate ? current?.unlocked : false,
			scores:
				duplicate && current?.scores ? { ...current.scores } : rankings?.scores,
			contributions: rankings?.contributions,
		});
		this.picklistId = id;
		if (duplicate && current) this.setIcon(id, this.iconFor(current.id));
		if (!duplicate && !rankings) this.updateWeights(this.weights);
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
		current.teams = rankedPicklistTeams(current.teams, current.scores ?? {});
	}

	moveTeam(team: number, target: number) {
		const current = this.picklist;
		if (!current?.unlocked || team === target) return;
		const from = current.teams.indexOf(team),
			to = current.teams.indexOf(target);
		if (from < 0 || to < 0) return;
		current.teams = moveTeamTo(current.teams, team, to);
	}
}
