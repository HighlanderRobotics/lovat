import { AdministrationStore } from '#lib/features/administration/store.svelte.ts';
import { PicklistsStore } from '#lib/features/picklists/store.svelte.ts';
import { StrategyStore } from '#lib/features/strategy/store.svelte.ts';
import { TeamLookupStore } from '#lib/features/team-lookup/store.svelte.ts';
import { SettingsStore } from '#lib/features/settings/store.svelte.ts';
import { Submission } from '#lib/shared/forms/submission.svelte.ts';
import { selectionScope, type RouteName } from '#lib/app/routing/routes.ts';
import { QuestionsStore } from '#lib/features/questions/store.svelte.ts';
import { FormsStore } from '#lib/features/forms/store.svelte.ts';
import { MembersStore } from '#lib/features/members/store.svelte.ts';
import { ApiKeysStore } from '#lib/features/api-keys/store.svelte.ts';
import { AssignmentsStore } from '#lib/features/assignments/store.svelte.ts';
import { ScoutingStore } from '#lib/features/scouting/store.svelte.ts';
import { DataSourceError, type DashboardDataSource } from '#lib/data/source.ts';
import type {
	DataSources,
	TournamentSummary,
	UserSummary,
	EventSchedule,
	EventSummary,
	MatchStatus,
	TeamStanding,
	TeamSummary,
} from '#lib/data/model.ts';
import {
	syncLiveActivity,
	stopLiveActivity,
} from '#lib/native/liveActivity.ts';
import { defaultDataSource } from '#lib/data/scenario.ts';
export const DASHBOARD_SESSION = Symbol('dashboard-session');
export type Choice = {
	kind: 'checkbox' | 'radio' | 'switch';
	key: string;
	group: string;
	initial: boolean;
	label: string;
	all?: boolean;
};
export class DashboardSession {
	readonly picklists = new PicklistsStore();
	readonly strategy = new StrategyStore();
	/** Every feature reads and writes through this boundary. */
	readonly data: DashboardDataSource;
	readonly administration: AdministrationStore;
	constructor(data: DashboardDataSource = defaultDataSource()) {
		this.data = data;
		this.forms.canManage = () => this.user?.role === 'admin';
		this.strategy.canEdit = () => this.user?.role === 'admin';
		this.administration = new AdministrationStore(data, () => this.user);
	}
	event = $state<EventSummary>();
	/** Current-event standings, shared by Home, Rankings and Team Lookup. */
	standings = $state<TeamStanding[]>([]);
	/** The match on the field and the event team's next match, shared by Home and the Live Activity. */
	matchStatus = $state<MatchStatus>();
	/** Full roster is independent of whether official rankings are published. */
	roster = $state<TeamSummary[]>();
	rosterFailed = $state(false);
	#epoch = 0;
	#selection: Promise<void> = Promise.resolve();
	#loading?: Promise<void>;
	#refresh?: Promise<void>;
	async #readContext(epoch: number) {
		try {
			await this.#selection;
			if (epoch !== this.#epoch) return;
			const [event, user] = await Promise.all([
				this.data.currentEvent().catch((error) => {
					if (error instanceof DataSourceError && error.code === 'not-found')
						return undefined;
					throw error;
				}),
				this.data.currentUser(),
			]);
			const [standings, matchStatus, roster] = event
				? await Promise.all([
						this.data.listStandings(event.id),
						this.data.matchStatus(event.id),
						this.data.listTeams(event.id).catch(() => undefined),
					])
				: ([[], undefined, undefined] as const);
			if (epoch !== this.#epoch) return;
			const previousRoster =
				this.event?.id === event?.id ? this.roster : undefined;
			this.user = user;
			this.event = event;
			this.standings = [...standings];
			this.matchStatus = matchStatus;
			this.roster = roster ?? previousRoster;
			this.rosterFailed = !!event && roster === undefined;
			void this.syncLiveActivity();
		} catch (error) {
			if (epoch !== this.#epoch) return;
			throw error;
		}
	}
	/** Coalesce bootstrap reads and discard snapshots from superseded event selections. */
	ensureLoaded(): Promise<void> {
		if (!this.#loading) {
			const loading = this.#readContext(this.#epoch).catch((error) => {
				if (this.#loading === loading) this.#loading = undefined;
				throw error;
			});
			this.#loading = loading;
		}
		return this.#loading;
	}
	/** Refresh the complete event projection atomically, retaining loaded data on failure. */
	refreshEvent(): Promise<void> {
		if (!this.#refresh) {
			const refresh = this.#readContext(this.#epoch).finally(() => {
				if (this.#refresh === refresh) this.#refresh = undefined;
			});
			this.#refresh = refresh;
		}
		return this.#refresh;
	}
	async refreshMatchStatus() {
		const event = this.event;
		const epoch = this.#epoch;
		if (!event) return;
		const status = await this.data.matchStatus(event.id);
		if (
			epoch !== this.#epoch ||
			event.id !== this.event?.id ||
			status.eventId !== event.id
		)
			return;
		this.matchStatus = status;
		await this.syncLiveActivity();
	}
	/** Starts, updates or ends the iOS match tracker; a no-op outside the Tauri app. */
	async syncLiveActivity() {
		if (this.event && this.matchStatus)
			await syncLiveActivity(this.event, this.matchStatus);
		else await stopLiveActivity();
	}
	/** Bumped whenever the selected event changes, so cached screens rebuild. */
	dataRevision = $state(0);
	user = $state<UserSummary>();
	sources = $state<DataSources>();
	apiKeyCount = $state<number>();
	/** Everything Settings summarizes. Sources and keys are optional: a failed read shows as unknown. */
	async loadSettings() {
		const [user, sources, keys] = await Promise.all([
			this.data.currentUser(),
			this.data.dataSources().catch(() => undefined),
			this.data.listApiKeys().catch(() => undefined),
		]);
		const own =
			this.administration.demo && this.administration.loaded
				? this.administration.members.find((member) => member.self)
				: undefined;
		this.user = own ? { ...user, name: own.name } : user;
		this.sources = sources;
		this.apiKeyCount = this.administration.loaded
			? this.administration.keys.length
			: keys?.length;
		await this.ensureLoaded().catch(() => {});
	}
	/** Switches the event every screen reads, then reloads its data. */
	async selectTournament(tournament: TournamentSummary | null) {
		const epoch = ++this.#epoch;
		this.#loading = undefined;
		this.#refresh = undefined;
		const selection = this.#selection.then(() =>
			this.data.selectTournament(tournament),
		);
		this.#selection = selection.catch(() => {});
		await selection;
		if (epoch !== this.#epoch) return;
		// Also invalidate any bootstrap started while the selection was pending.
		this.#epoch++;
		this.#loading = undefined;
		this.event = undefined;
		this.standings = [];
		this.matchStatus = undefined;
		this.roster = undefined;
		this.rosterFailed = false;
		this.schedule = undefined;
		this.dataRevision++;
		if (tournament) await this.ensureLoaded();
		else {
			this.#loading = Promise.resolve();
			await this.syncLiveActivity();
		}
	}
	/** The event's match schedule with scouting state, for the Match Schedule page. */
	schedule = $state<EventSchedule>();
	#scheduleRequest?: { epoch: number; promise: Promise<void> };
	async loadSchedule() {
		await this.ensureLoaded();
		const event = this.event;
		const epoch = this.#epoch;
		if (!event) return;
		if (this.#scheduleRequest?.epoch === epoch)
			return this.#scheduleRequest.promise;
		const promise = this.data
			.listSchedule(event.id)
			.then((schedule) => {
				if (
					epoch === this.#epoch &&
					event.id === this.event?.id &&
					schedule.eventId === event.id
				)
					this.schedule = schedule;
			})
			.finally(() => {
				if (this.#scheduleRequest?.promise === promise)
					this.#scheduleRequest = undefined;
			});
		this.#scheduleRequest = { epoch, promise };
		return promise;
	}

	loadAssignments() {
		return this.assignments.load(this.data, this.forms.formId);
	}
	readonly teamLookup = new TeamLookupStore();
	readonly questions = new QuestionsStore();
	readonly forms = new FormsStore();
	readonly members = new MembersStore();
	readonly apikeys = new ApiKeysStore();
	readonly assignments = new AssignmentsStore();
	readonly scouting = new ScoutingStore();
	readonly settings = new SettingsStore();

	submission = new Submission();
	retrySubmission?: () => void;
	promoteAnalysts() {
		const selected = (this.choices.analysts ?? []).filter(
			(item) => this.checks[item.key] ?? item.initial,
		);
		for (const item of selected) {
			this.members.promoted[item.label] = true;
			this.checks[item.key] = false;
		}
		this.members.promotionNotice = `Promoted ${selected.length} analyst${selected.length === 1 ? '' : 's'}`;
	}
	currentTab = $state('Home');
	currentRoute = $state<RouteName>('home');
	required(kind: string) {
		return (
			this.checks[`question:${kind}:required`] ??
			['Rating', 'Single select'].includes(kind)
		);
	}
	allSelected(scope: string) {
		const total =
			scope === 'api-keys'
				? (this.apikeys.apiRecords?.length ?? 0)
				: (this.choices[scope]?.length ?? 0);
		return total > 0 && this.count(scope) === total;
	}
	searchOpen = $state<Record<string, boolean>>({});
	collapsed = $state<Record<string, boolean>>({});
	scrolls: Record<string, number> = {};
	values = $state<Record<string, string>>({});
	checks = $state<Record<string, boolean>>({});
	groups = $state<Record<string, string>>({});
	choices = $state<
		Record<string, { key: string; label: string; initial: boolean }[]>
	>({});
	scope(route: RouteName) {
		return selectionScope(route);
	}
	onSelectionChange?: (scope: string) => void;
	count(scope: string) {
		if (scope === 'api-keys' && this.apikeys.apiRecords)
			return this.apikeys.apiRecords.filter(
				(record) => this.apikeys.apiSelected[record.id],
			).length;
		return (this.choices[scope] ?? []).filter(
			(item) => this.checks[item.key] ?? item.initial,
		).length;
	}
	checked(choice: Choice): boolean {
		return choice.all
			? this.count(choice.group) === (this.choices[choice.group]?.length ?? 0)
			: (this.checks[choice.key] ?? choice.initial);
	}
	setChecked(choice: Choice, checked: boolean) {
		if (choice.kind === 'switch') this.questions.formDirty = true;
		if (choice.all) this.selectAll(choice.group, false, checked);
		else this.checks[choice.key] = checked;
		this.onSelectionChange?.(choice.group);
	}
	selectAll(scope: string, onlyFirst = false, checked = true) {
		for (const [index, item] of (this.choices[scope] ?? []).entries())
			this.checks[item.key] = checked && (!onlyFirst || index === 0);
	}
	apply(scope: string) {
		this.settings.apply(
			scope,
			this.choices[scope] ?? [],
			this.checks,
			this.groups.at,
		);
	}
}
