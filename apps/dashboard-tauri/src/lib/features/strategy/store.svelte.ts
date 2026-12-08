import type { UserSummary, MatchSummary } from '#lib/data/model.ts';
import { WorkspaceSync } from '#lib/shared/workspace/sync.ts';
import { loadDraft, saveDraft } from '#lib/shared/workspace/storage.ts';
import type {
	StrategyPlan,
	Phase,
	Stroke,
	TeamMarker,
} from '#lib/features/strategy/model.ts';

const quickBoard = (plan: StrategyPlan) =>
	plan?.private && plan.matchKey === null;

export class StrategyStore {
	tab = $state('Overview');
	notes = $state('');
	lines = $state<string[]>([]);
	plans = $state<StrategyPlan[]>([]);
	preview = $state<StrategyPlan>();
	planId = $state('');
	phase = $state<Phase>('auto');
	selectedAlliance = $state<'red' | 'blue'>('blue');
	slots = $state<(number | null)[]>([null, null, null, null, null, null]);
	private partition = '';
	private context = '';
	storageNotice = $state('');
	private shownStorageNotice = '';
	showStorageNotice(message: string) {
		if (this.shownStorageNotice === message) return false;
		this.shownStorageNotice = message;
		return true;
	}
	private remote?: WorkspaceSync<StrategyPlan>;
	canEdit = () => false;
	async load(
		kind: 'mock' | 'api',
		user: UserSummary | undefined,
		eventId: string,
	) {
		const context = `${kind}:${user?.email ?? 'anonymous'}:${eventId}`;
		if (this.context === context) return;
		this.context = context;
		this.storageNotice = '';
		this.shownStorageNotice = '';
		this.preview = undefined;
		this.partition =
			kind === 'mock'
				? 'demo'
				: `${user?.team ?? 'none'}:${user?.email ?? 'anonymous'}`;
		const saved = loadDraft<StrategyPlan[]>(this.partition, 'strategy', []);
		this.plans = Array.isArray(saved)
			? saved.filter(
					(plan) =>
						plan &&
						typeof plan.id === 'string' &&
						plan.boards &&
						plan.notes &&
						Array.isArray(plan.participants) &&
						!quickBoard(plan) &&
						(!plan.private || user?.role === 'admin'),
				)
			: [];
		if (kind === 'api') {
			this.remote = new WorkspaceSync(
				this.partition,
				'strategies',
				(message) => {
					this.storageNotice = message;
					if (!message) this.shownStorageNotice = '';
				},
				() => this.canEdit(),
				quickBoard,
				true,
			);
			try {
				this.plans = await this.remote.load(this.plans);
			} catch (error) {
				this.storageNotice =
					error instanceof Error
						? error.message
						: 'Could not load shared strategies.';
			}
		}
		this.planId = this.plans.find((plan) => plan.eventId === eventId)?.id ?? '';
	}
	retrySync() {
		this.remote?.retry(JSON.parse(JSON.stringify(this.plans)));
	}
	get plan() {
		return (
			this.plans.find((plan) => plan.id === this.planId) ??
			(this.preview?.id === this.planId ? this.preview : undefined)
		);
	}
	openMatch(eventId: string, match: MatchSummary) {
		const existing = this.plans.find(
			(plan) => plan.eventId === eventId && plan.matchKey === match.key,
		);
		if (existing) {
			this.planId = existing.id;
			return existing;
		}
		if (!this.canEdit()) {
			this.preview = {
				id: 'schedule:' + match.key,
				eventId,
				matchKey: match.key,
				label: match.label,
				participants: [...match.red, ...match.blue],
				private: false,
				notes: {},
				boards: { auto: [], teleop: [], endgame: [] },
				updatedAt: '',
			};
			this.planId = this.preview.id;
			return this.preview;
		}
		return this.create(
			eventId,
			match.key,
			match.label,
			[...match.red, ...match.blue],
			false,
		);
	}
	quick(eventId = 'none') {
		if (!this.canEdit())
			throw new Error('Quick Whiteboard is only available to an Admin.');
		return this.create(eventId, null, 'Quick Whiteboard', [], true);
	}
	private create(
		eventId: string,
		matchKey: string | null,
		label: string,
		participants: number[],
		isPrivate: boolean,
	) {
		const plan: StrategyPlan = {
			id: `local:${crypto.randomUUID()}`,
			eventId,
			matchKey,
			label,
			private: isPrivate,
			participants,
			notes: {},
			boards: {
				auto: [],
				teleop: [],
				transition: [],
				inactive: [],
				active: [],
				endgame: [],
			},
			updatedAt: new Date().toISOString(),
		};
		this.planId = plan.id;
		if (quickBoard(plan)) {
			this.preview = plan;
		} else {
			this.plans.push(plan);
			this.persist(false);
		}
		return plan;
	}
	saveNote(team: string, text: string) {
		if (!this.canEdit()) throw new Error('Read-only strategy access.');
		if (!this.plan) return;
		this.plan.notes[team] = text;
		this.plan.updatedAt = new Date().toISOString();
		this.persist();
	}
	saveBoard(strokes: Stroke[]) {
		if (!this.canEdit()) throw new Error('Read-only strategy access.');
		if (!this.plan) return;
		if (
			strokes.length > 500 ||
			strokes.some(
				(stroke) =>
					stroke.points.length > 4096 ||
					stroke.points.some((point) =>
						point.some((n) => !Number.isFinite(n) || n < 0 || n > 1),
					),
			)
		)
			throw new Error('The board exceeds its drawing limits.');
		this.plan.boards[this.phase] = JSON.parse(JSON.stringify(strokes));
		this.plan.updatedAt = new Date().toISOString();
		if (!quickBoard(this.plan)) this.persist();
	}
	saveMarkers(markers: TeamMarker[]) {
		if (!this.canEdit()) throw new Error('Read-only strategy access.');
		if (!this.plan) return;
		if (
			markers.some(
				(m) =>
					!this.plan!.participants.includes(m.team) ||
					![m.x, m.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1),
			)
		)
			throw new Error('Invalid team position.');
		this.plan.markers ??= {};
		this.plan.markers[this.phase] = JSON.parse(JSON.stringify(markers));
		if (!quickBoard(this.plan)) this.persist();
	}

	persist(sync = true) {
		const warning = saveDraft(this.partition, 'strategy', this.plans);
		if (warning) throw new Error(warning);
		if (sync) this.remote?.save(JSON.parse(JSON.stringify(this.plans)));
	}
}
