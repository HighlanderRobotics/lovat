<script lang="ts">
	import { onDestroy, untrack, tick } from 'svelte';
	import { teamColor } from '#lib/shared/workspace/teamColor.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import DesktopLiveDraft from './DesktopLiveDraft.svelte';
	import type { DraftTeamContext } from './live-draft.ts';
	import Icon from '#lib/components/Icon.svelte';
	import PicklistSharing from './PicklistSharing.svelte';
	import { lovatAPI, raise } from '#lib/api/client.ts';
	import PicklistIconPicker from './PicklistIconPicker.svelte';
	import { defaultPicklistIcon, type PicklistIcon } from './icons.ts';
	import DesktopPicklistWorkspace from './workspace/DesktopPicklistWorkspace.svelte';
	import {
		mergeDraftOrder,
		readWorkspace,
		type Workspace,
		type PicklistPermissions,
		defaultPermissions,
	} from './workspace/collaboration.ts';
	import {
		palettePartition,
		readPerformancePalette,
		type PerformancePalette,
	} from './workspace/performance-colors.ts';
	import PartnerMerge from './PartnerMerge.svelte';
	import {
		Button,
		Dialog,
		TextField,
		SearchField,
		Select,
		IconButton,
		Menu,
		MenuItem,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import { picklistWeights } from '#lib/metrics.ts';
	import { isTauri, operatingSystem } from '#lib/config.ts';
	import { tickSelection } from './selectionHaptics.ts';
	import {
		downloadText,
		csvCell,
		loadDraft,
		saveDraft,
	} from '#lib/shared/workspace/storage.ts';
	import { copy } from '#lib/features/forms/domain.ts';
	import {
		loadCustomRatings,
		selectedCustomWeights,
		customWeightLabel,
		type CustomRatingMetric,
	} from './custom-form-metrics.ts';
	import {
		criteriaWeights,
		roundCriteria,
		nextSort,
		sortPicklistRows,
		tiers,
		partnerRanks,
		rankDelta,
		type Tier,
		type Sort,
		type Assessments,
	} from './planning.ts';
	let {
		session,
		route,
		onaction,
		desktop = false,
	}: FeaturePageProps = $props();
	const store = $derived(session.picklists),
		current = $derived(store.picklist),
		admin = $derived(session.user?.role === 'admin'),
		library = $derived(['picklists.list', 'picklists.empty'].includes(route)),
		editing = $derived(route === 'picklists.create'),
		teamPage = $derived(route === 'picklists.team');
	let colorMode = $state<PerformancePalette>('off');
	let draftIcon = $state<PicklistIcon>(defaultPicklistIcon);
	function iconFor(id: string) {
		return store.iconFor(id);
	}
	function setPicklistIcon(id: string, icon: PicklistIcon) {
		store.setIcon(id, icon);
	}
	$effect(() => {
		const selected = current?.id;
		if (
			desktop &&
			store.scopeMatches(session.data.kind, session.user, session.event?.id) &&
			selected &&
			(route === 'picklists.detail' || route === 'picklists.unlocked')
		) {
			untrack(() => store.recordOpened(selected));
		}
	});

	$effect(() => {
		const partition = palettePartition(session.data.kind, session.user);
		const view = route;
		void view;
		untrack(() => {
			colorMode = readPerformancePalette(partition);
		});
	});
	const appleNativeAppearance =
		isTauri && ['ios', 'macos'].includes(operatingSystem());
	const minWeight = 0,
		maxWeight = 10;
	const weightPosition = (step: number) =>
		`${((step - minWeight) * 100) / (maxWeight - minWeight)}%`;
	let query = $state(''),
		name = $state(''),
		weights = $state<Record<string, number>>({}),
		error = $state(''),
		notice = $state(''),
		busy = $state(false),
		settings = $state(false),
		confirmation = $state<'unlock' | 'reset' | 'delete' | null>(null),
		dragged = $state<number>();
	const hasWeight = $derived(
		picklistWeights.some(
			(metric) => (weights[metric.localizedName] ?? 3) > 0,
		) || selectedCustomWeights(weights).length > 0,
	);
	type Preview = Awaited<ReturnType<typeof store.getWeightedRankings>>;
	let preview = $state<{ weights: typeof weights; rankings: Preview }>();
	let previewStatus = $state<'loading' | 'error' | 'idle'>('idle');
	$effect(() => {
		if (!editing || !admin) return;
		const snapshot = weights;
		const selectedEvent = session.event?.id;
		const canRank = hasWeight;
		const data = session.data;
		const picklists = store;
		// Don't request intermediate slider positions. Ignore an old response when
		// weights, tournament or route change before it arrives.
		const canRequest = canRank && (data.kind !== 'api' || !!selectedEvent);
		untrack(() => {
			preview = undefined;
			previewStatus = canRequest ? 'loading' : 'idle';
		});
		if (!canRequest) return;
		let cancelled = false;
		const timer = setTimeout(
			() => {
				void picklists.getWeightedRankings(data, snapshot).then(
					(rankings) => {
						if (cancelled) return;
						preview = { weights: snapshot, rankings };
						previewStatus = 'idle';
					},
					() => {
						if (!cancelled) previewStatus = 'error';
					},
				);
			},
			data.kind === 'api' ? 300 : 0,
		);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	});
	const connectedList = $derived(
		session.data.kind === 'api' &&
			(current?.source === 'shared' || current?.source === 'mutable'),
	);

	let pointerId: number | null = null;
	let originalOrder: number[] = [];
	let dragX = 0,
		dragY = 0,
		scrollFrame = 0;
	let dragBody: HTMLElement | null = null;
	function moveAtPointer() {
		if (
			pointerId === null ||
			dragged === undefined ||
			!current ||
			!admin ||
			!current.unlocked
		)
			return;
		const row = document
			.elementFromPoint(dragX, dragY)
			?.closest<HTMLTableRowElement>('tr[data-team]');
		const target = Number(row?.dataset.team);
		if (
			Number.isSafeInteger(target) &&
			target > 0 &&
			current.teams.includes(target)
		)
			store.moveTeam(dragged, target);
	}
	function scrollWhileDragging() {
		if (pointerId === null) return;
		if (dragBody) {
			const rect = dragBody.getBoundingClientRect();
			const delta =
				dragY < rect.top + 44 ? -8 : dragY > rect.bottom - 44 ? 8 : 0;
			if (delta) {
				dragBody.scrollTop += delta;
				moveAtPointer();
			}
		}
		scrollFrame = requestAnimationFrame(scrollWhileDragging);
	}
	function startDrag(number: number, e: PointerEvent) {
		if (
			!admin ||
			!current?.unlocked ||
			busy ||
			(desktop && !canReorder) ||
			e.button !== 0 ||
			pointerId !== null
		)
			return;
		e.preventDefault();
		pointerId = e.pointerId;
		dragged = number;
		originalOrder = [...current.teams];
		dragX = e.clientX;
		dragY = e.clientY;
		const handle = e.currentTarget as HTMLButtonElement;
		dragBody = handle.closest<HTMLElement>(
			desktop ? '.picklist-table-region' : '.workspace-body',
		);
		handle.closest('table')!.setPointerCapture(e.pointerId);
		scrollFrame = requestAnimationFrame(scrollWhileDragging);
	}
	function moveDrag(e: PointerEvent) {
		if (e.pointerId !== pointerId) return;
		e.preventDefault();
		dragX = e.clientX;
		dragY = e.clientY;
		moveAtPointer();
	}
	function finishDrag(e: PointerEvent, cancel = false) {
		if (e.pointerId !== pointerId) return;
		cancelAnimationFrame(scrollFrame);
		const number = dragged;
		pointerId = null;
		dragged = undefined;
		dragBody = null;
		if (cancel && current) current.teams = [...originalOrder];
		else if (current && number !== undefined) {
			store.persist();
			notice = `Team ${number} moved to position ${current.teams.indexOf(number) + 1}. Save order to sync.`;
		}
	}
	onDestroy(() => {
		cancelAnimationFrame(scrollFrame);
		if (pointerId !== null && current) current.teams = [...originalOrder];
	});
	const rows = $derived(
		store.picklists.filter(
			(item) =>
				item.name.toLowerCase().includes(query.toLowerCase()) &&
				store.availableAtEvent(item, session.event?.id),
		),
	);
	const back = () => onaction({ type: 'navigation.back' });
	async function run(fn: () => void | Promise<void>) {
		if (busy) return;
		busy = true;
		error = '';
		try {
			await fn();
		} catch (e) {
			error =
				e instanceof Error
					? e.message
					: 'Could not save. Your draft has been kept.';
		} finally {
			busy = false;
		}
	}
	function create() {
		name = '';
		draftIcon = defaultPicklistIcon;
		weights = {};
		store.editingPicklist = false;
		onaction({ type: 'navigation.open', route: 'picklists.create' });
	}
	function choose(id: string) {
		void run(async () => {
			store.picklistId = id;
			await store.loadSelected(session.data);
			store.persist();
			onaction({
				type: 'navigation.open',
				route: store.picklist?.unlocked
					? 'picklists.unlocked'
					: 'picklists.detail',
				params: { list: id },
			});
		});
	}
	const qualificationOrder = $derived.by(() => {
		const known = (session.standings ?? []).filter(
			(row) =>
				row.eventId === session.event?.id &&
				Number.isInteger(row.rank) &&
				(row.rank ?? 0) > 0,
		);
		const rosterNumbers = new Set((session.roster ?? []).map((t) => t.number));
		if (
			!rosterNumbers.size ||
			known.length !== rosterNumbers.size ||
			new Set(known.map((row) => row.rank)).size !== known.length ||
			new Set(known.map((row) => row.team.number)).size !== known.length ||
			known.some((row) => !rosterNumbers.has(row.team.number))
		)
			return undefined;
		return [...known]
			.sort((a, b) => a.rank! - b.rank!)
			.map((row) => row.team.number);
	});
	const standingByTeam = $derived(
		new Map(session.standings.map((row) => [row.team.number, row])),
	);
	let teamQuery = $state('');
	let liveDraft = $state(false);
	let liveContext = $state<DraftTeamContext>({});
	let draftShared = $state(false);
	let draftModeOpen = $state(false);
	function enterDraft(shared: boolean) {
		const snapshot = workspaceView?.draftContext();
		if (!snapshot) {
			error = 'Wait for the picklist to load before opening the draft.';
			return;
		}
		liveContext = snapshot;
		draftShared = shared;
		draftModeOpen = false;
		liveDraft = true;
	}
	function openDraft() {
		if (session.data.kind === 'api') draftModeOpen = true;
		else enterDraft(false);
	}

	let workspaceView = $state<ReturnType<typeof DesktopPicklistWorkspace>>();
	let iconPickerOpen = $state(false);
	let sharingOpen = $state(false);
	let sharingBusy = $state(false);
	let sharingError = $state('');
	let sharingEditable = $state(false);
	let sharingPermissions = $state<PicklistPermissions>(defaultPermissions());
	let sharingMembers = $state<{ id: string; name: string; role: string }[]>([]);
	let sharingLoading = $state(false);
	let refreshCount = $state(0);
	let deleteTarget = $state<string>();
	function askDelete(id: string) {
		if (!store.canDeleteLocal(id)) return;
		deleteTarget = id;
		confirmation = 'delete';
	}
	async function openSharing() {
		if (!workspaceView) return;
		const scope = localPartition;
		const state = workspaceView.sharingState();
		sharingPermissions = state.permissions;
		sharingEditable = state.editable;
		sharingError = '';
		sharingMembers = [];
		sharingOpen = true;
		sharingLoading = true;
		try {
			if (session.data.kind === 'mock') {
				sharingMembers = [
					{ id: 'member-1', name: 'Alex M', role: 'ANALYST' },
					{ id: 'admin-2', name: 'Sam R', role: 'SCOUTING_LEAD' },
				];
			} else {
				const response = await lovatAPI.get('/v1/manager/users');
				if (!response.ok) raise(response, 'Could not load team members.');
				if (scope !== localPartition || !sharingOpen) return;
				sharingMembers = response
					.json<
						{
							id: string;
							username: string | null;
							email: string;
							role: string;
						}[]
					>()
					.filter((m) => m.email !== session.user?.email)
					.map((m) => ({
						id: m.id,
						name: m.username || m.email,
						role: m.role,
					}));
			}
		} catch (e) {
			if (scope === localPartition)
				sharingError = e instanceof Error ? e.message : String(e);
		} finally {
			if (scope === localPartition) sharingLoading = false;
		}
	}
	async function publishPicklist() {
		if (!workspaceView || sharingBusy || !sharingEditable) return;
		sharingBusy = true;
		sharingError = '';
		try {
			if (
				await workspaceView.sharePicklist($state.snapshot(sharingPermissions))
			)
				sharingOpen = false;
			else
				sharingError =
					'Could not save sharing permissions. Reload and try again.';
		} catch (e) {
			sharingError =
				e instanceof Error ? e.message : 'Could not save sharing permissions.';
		} finally {
			sharingBusy = false;
		}
	}
	let renamingTitle = $state(false);
	let titleDraft = $state('');
	let titleInput = $state<HTMLInputElement>();
	async function beginRenameTitle() {
		if (!current || (!admin && current.access !== 'edit') || !workspaceView)
			return;
		titleDraft = current.name;
		renamingTitle = true;
		await tick();
		titleInput?.focus();
		titleInput?.select();
	}
	async function finishRenameTitle() {
		if (!renamingTitle) return;
		const next = titleDraft.trim();
		renamingTitle = false;
		if (next && workspaceView) await workspaceView.renamePicklist(next);
	}
	const showWorkspace = $derived(
		desktop &&
			!!session.event &&
			!!current &&
			!library &&
			!editing &&
			!teamPage &&
			!liveDraft,
	);
	function duplicateWorkspace(doc: Workspace, order: number[]) {
		if (!current || !admin) return;
		store.addPicklist(current.name + ' copy', true);
		const copy = store.picklist!;
		copy.teams = [...order];
		copy.eventId = doc.eventId;
		copy.unlocked = doc.mode === 'manual';
		const partition = store.partition + ':' + doc.eventId + ':' + copy.id;
		const duplicate = {
			...doc,
			listId: copy.id,
			id: doc.eventId + ':' + copy.id,
			name: copy.name,
			teams: mergeDraftOrder(order, doc.teams),
			leases: {},
			change: 'edit',
		};
		delete duplicate.restoreRevision;
		delete duplicate.permissions;
		saveDraft(partition, 'workspace-table', duplicate);
		store.persist();
		onaction({
			type: 'navigation.open',
			route: copy.unlocked ? 'picklists.unlocked' : 'picklists.detail',
			params: { list: copy.id },
		});
	}
	async function duplicateFromLibrary(id: string) {
		if (!admin || !session.event || busy) return;
		await run(async () => {
			const event = session.event!.id,
				partition = store.partition;
			const source = store.picklists.find(
				(p) => p.id === id && store.availableAtEvent(p, event),
			);
			if (!source || !partition) throw new Error('Picklist is unavailable.');
			const key = partition + ':' + event + ':' + id;
			let doc: Workspace | null = null;
			if (source.source === 'workspace') {
				const record = await readWorkspace(event + ':' + id);
				if (!record || record.deleted)
					throw new Error('Picklist is unavailable.');
				doc = record.value;
			} else {
				doc = loadDraft<Workspace | null>(key, 'workspace-table', null);
			}
			if (
				!library ||
				session.event?.id !== event ||
				store.partition !== partition ||
				!store.scopeMatches(session.data.kind, session.user, event)
			)
				return;
			if (
				doc &&
				(doc.id !== event + ':' + id ||
					doc.listId !== id ||
					doc.eventId !== event)
			)
				throw new Error('Picklist scope changed.');
			store.picklistId = id;
			if (doc) {
				duplicateWorkspace(
					doc,
					doc.mode === 'manual'
						? doc.teams
						: source.teams.length
							? source.teams
							: doc.teams,
				);
			} else {
				await store.loadSelected(session.data);
				if (
					!library ||
					store.partition !== partition ||
					store.picklistId !== id ||
					session.event?.id !== event
				)
					return;
				store.addPicklist(source.name + ' copy', true);
				store.persist();
				onaction({
					type: 'navigation.open',
					route: store.picklist?.unlocked
						? 'picklists.unlocked'
						: 'picklists.detail',
					params: { list: store.picklistId },
				});
			}
		});
	}
	function updateWorkspace(
		doc: Workspace,
		shared: boolean,
		ranked: number[],
		scores: Record<number, number | undefined>,
	) {
		if (
			!current ||
			current.id !== doc.listId ||
			session.event?.id !== doc.eventId
		)
			return;
		current.name = doc.name;
		if (doc.criteria.some((c) => c.weight !== 0)) current.scores = scores;
		if (current.teams.join(',') !== ranked.join(','))
			current.teams = [...ranked];
		current.unlocked = doc.mode === 'manual';
		if (shared) {
			current.source = 'workspace';
			current.shared = true;
			current.eventId = doc.eventId;
		}
		assessments = doc.assessments;
		if (!shared)
			saveDraft(localPartition, 'picklist-assessments', doc.assessments);
		store.persist();
	}
	let sort = $state<Sort>(null);
	let assessments = $state<Assessments>({});
	let assessmentTeam = $state<number | null>(null);
	let draftTier = $state<Tier>('');
	let draftReason = $state('');
	let compareId = $state('');
	let comparison = $state<number[]>([]);
	let comparing = $state(false);
	let compareError = $state('');
	let compareRequest = 0;
	let ratings = $state.raw<CustomRatingMetric[]>([]);
	let ratingId = $state('');
	let ratingsLoading = $state(false);
	let ratingsLoaded = $state(false);
	let ratingsError = $state('');
	let ratingsRequest = 0;
	let ratingsScope = $state('');
	const activeRatingsScope = $derived(
		JSON.stringify([
			session.user?.email,
			session.user?.team,
			session.event?.id,
			current?.id,
		]),
	);
	const canLoadRatings = $derived(
		desktop &&
			session.data.kind === 'api' &&
			!!session.event &&
			!!session.user?.team,
	);
	const rating = $derived(
		ratingsScope === activeRatingsScope
			? ratings.find((item) => item.id === ratingId)
			: undefined,
	);
	const customWeights = $derived(selectedCustomWeights(weights));
	const availableRatings = $derived(
		(ratingsScope === activeRatingsScope ? ratings : []).filter(
			(item) =>
				editing || current?.teams.some((number) => item.teams.has(number)),
		),
	);
	function addCustomWeight(id: string) {
		if (
			!id ||
			!canLoadRatings ||
			customWeights.length >= 8 ||
			!ratings.some((metric) => metric.id === id)
		)
			return;
		weights = { ...weights, ['custom:' + id]: 3 };
	}
	function removeCustomWeight(id: string) {
		const next = { ...weights };
		delete next['custom:' + id];
		weights = next;
	}
	function selectRating(id: string) {
		ratingId = id;
		if (
			!id &&
			(sort?.key === 'custom-rating' || sort?.key === 'rating-samples')
		)
			sort = null;
	}
	async function refreshRatings() {
		if (!canLoadRatings || !session.event) return;
		const token = ++ratingsRequest,
			partition = localPartition,
			eventId = session.event.id;
		const userTeam = session.user?.team,
			email = session.user?.email;
		const active = () =>
			ratingsRequest === token &&
			localPartition === partition &&
			session.event?.id === eventId &&
			session.user?.team === userTeam &&
			session.user?.email === email;
		ratingsLoading = true;
		ratingsScope = activeRatingsScope;
		ratingsLoaded = false;
		ratingsError = '';
		ratings = [];
		selectRating('');
		try {
			const results = await loadCustomRatings(session.data, eventId, active);
			if (active()) {
				ratings = results;
				ratingsLoaded = true;
			}
		} catch (failure) {
			if (active())
				ratingsError =
					failure instanceof Error
						? failure.message
						: 'Could not load form ratings.';
		} finally {
			if (active()) ratingsLoading = false;
		}
	}
	onDestroy(() => {
		ratingsRequest++;
	});
	const localPartition = $derived(
		store.partition +
			':' +
			(session.event?.id ?? 'no-event') +
			':' +
			(current?.id ?? 'none'),
	);
	const canPlan = $derived(
		desktop && admin && !!current && !!session.event && !!store.partition,
	);
	const comparisonOptions = $derived(
		store.picklists.filter(
			(item) =>
				item.id !== current?.id && store.canCompare(item, session.event?.id),
		),
	);
	const compareRanks = $derived(partnerRanks(comparison));
	const ownRanks = $derived(partnerRanks(current?.teams ?? []));
	const canReorder = $derived(
		!!current?.unlocked && admin && !sort && !teamQuery.trim(),
	);
	function editAssessment(number: number) {
		if (!canPlan) return;
		assessmentTeam = number;
		draftTier = assessments[number]?.tier ?? '';
		draftReason = assessments[number]?.dnpReason ?? '';
	}
	function saveAssessment() {
		if (!canPlan || assessmentTeam === null) return;
		const next = { ...assessments };
		const reason = draftReason.trim().slice(0, 500);
		if (draftTier || reason)
			next[assessmentTeam] = { tier: draftTier, dnpReason: reason };
		else delete next[assessmentTeam];
		assessments = next;
		const failure = saveDraft(localPartition, 'picklist-assessments', next);
		if (failure) error = failure;
		assessmentTeam = null;
	}
	async function compareWith(id: string) {
		const request = ++compareRequest;
		compareId = id;
		comparison = [];
		compareError = '';
		comparing = !!id;
		if (!id) {
			if (sort?.key === 'partner' || sort?.key === 'delta') sort = null;
			return;
		}
		try {
			const teams = await store.comparisonOrder(
				session.data,
				id,
				session.event?.id,
			);
			if (request === compareRequest) comparison = teams;
		} catch (e) {
			if (request === compareRequest)
				compareError =
					e instanceof Error ? e.message : 'Comparison unavailable.';
		} finally {
			if (request === compareRequest) comparing = false;
		}
	}
	function sortColumn(key: string) {
		sort = nextSort(sort, key);
	}
	function direction(key: string) {
		return sort?.key === key ? sort.direction : 'none';
	}
	function sortValue(row: { number: number; index: number }, key: string) {
		const { number, index } = row;
		const standing = standingByTeam.get(number);
		switch (key) {
			case 'rank':
				return index + 1;
			case 'team':
				return number;
			case 'score':
				return current?.scores?.[number];
			case 'event-rank':
				return standing?.rank;
			case 'record':
				return standing?.record;
			case 'rp':
				return standing?.rankingPoints;
			case 'avg':
				return standing?.averageScore;
			case 'played':
				return standing?.played;
			case 'tier':
				return assessments[number]?.tier || undefined;
			case 'dnp':
				return assessments[number]?.dnpReason || undefined;
			case 'custom-rating':
				return rating?.teams.get(number)?.mean;
			case 'rating-samples':
				return rating?.target === 'team'
					? rating.teams.get(number)?.observations
					: rating?.teams.get(number)?.matches;
			case 'partner':
				return compareRanks.get(number);
			case 'delta':
				return rankDelta(ownRanks.get(number), compareRanks.get(number));
			default:
				return contributionsByTeam.get(number)?.get(key);
		}
	}
	const showLiveDraft = $derived(
		desktop &&
			!!session.event &&
			!!store.partition &&
			!library &&
			!editing &&
			!teamPage &&
			!!current &&
			liveDraft,
	);
	$effect(() => {
		const partition = localPartition;
		activeRatingsScope;
		untrack(() => {
			teamQuery = '';
			liveDraft = false;
			liveContext = {};
			draftModeOpen = false;
			renamingTitle = false;
			iconPickerOpen = false;
			sharingOpen = false;
			confirmation = null;
			deleteTarget = undefined;
			sort = null;
			assessments = loadDraft<Assessments>(
				partition,
				'picklist-assessments',
				{},
			);
			assessmentTeam = null;
			compareId = '';
			comparison = [];
			compareError = '';
			comparing = false;
			compareRequest++;
			ratingsRequest++;
			ratingsScope = '';
			ratings = [];
			ratingId = '';
			ratingsLoading = false;
			ratingsLoaded = false;
			ratingsError = '';
		});
	});
	const rankedRows = $derived(
		sortPicklistRows(
			(current?.teams ?? [])
				.map((number, index) => ({ number, index }))
				.filter(
					({ number }) =>
						!desktop ||
						!teamQuery.trim() ||
						[number, teamName(number)].some((part) =>
							String(part)
								.toLowerCase()
								.includes(teamQuery.trim().toLowerCase()),
						),
				),
			desktop ? sort : null,
			sortValue,
		),
	);
	const availableMetrics = $derived(
		desktop
			? picklistWeights.filter((metric) =>
					current?.contributions?.some((team) =>
						team.zScoresUnweighted.some((item) => item.type === metric.path),
					),
				)
			: [],
	);
	const contributionsByTeam = $derived(
		new Map(
			current?.contributions?.map((row) => [
				row.teamNumber,
				new Map(row.zScoresUnweighted.map((item) => [item.type, item.result])),
			]),
		),
	);
	const teamName = (number: number) =>
		session.roster?.find((team) => team.number === number)?.name ??
		`Team ${number}`;
	const shown = (value: number | undefined) =>
		value === undefined
			? '—'
			: value.toLocaleString(undefined, {
					minimumFractionDigits: 1,
					maximumFractionDigits: 1,
				});
	const saveOrder = () =>
		run(async () => {
			await store.saveOrder(session.data, session.user?.role);
			notice = 'Order saved';
		});
	function exportList() {
		if (!current) return;
		downloadText(
			'picklist.csv',
			[
				['Rank', 'Team', 'Name', 'Score'].map(csvCell).join(','),
				...current.teams.map((number, index) =>
					[index + 1, number, teamName(number), current.scores?.[number] ?? '']
						.map(csvCell)
						.join(','),
				),
			].join('\r\n'),
			'text/csv',
		);
	}
</script>

<Page
	title={showLiveDraft
		? (current?.name ?? 'Picklist') + ' · Live draft'
		: library
			? 'Picklists'
			: editing
				? store.editingPicklist
					? 'Edit Picklist'
					: 'Create Picklist'
				: teamPage
					? `${current?.name ?? 'Picklist'} - ${store.picklistTeam}`
					: (current?.name ?? 'Picklist')}
	large={library || desktop}
	titleRowActions={desktop && library}
	inlineLargeTitle={desktop && !library}
	{library}
	docked={library}
	back={library ? undefined : back}
>
	{#snippet titleIcon()}
		{#if desktop && !library && !editing && current}
			{#if showWorkspace}<button
					class="picklist-title-icon title-editable"
					aria-label="Change picklist icon"
					title="Change picklist icon"
					onclick={() => (iconPickerOpen = true)}
					><Icon name={iconFor(current.id)} size={26} /></button
				>
			{:else}<span class="picklist-title-icon"
					><Icon name={iconFor(current.id)} size={26} /></span
				>{/if}
		{/if}
	{/snippet}
	{#snippet titleText(text)}
		{#if showWorkspace && (current?.source === 'workspace' ? current.access === 'edit' || (current.access === undefined && admin) : admin) && workspaceView}
			{#if renamingTitle}
				<input
					class="picklist-title-input"
					aria-label="Picklist name"
					maxlength="100"
					bind:this={titleInput}
					bind:value={titleDraft}
					onblur={finishRenameTitle}
					onkeydown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault();
							void finishRenameTitle();
						} else if (e.key === 'Escape') {
							e.preventDefault();
							renamingTitle = false;
						}
					}}
				/>
			{:else}<button
					class="picklist-name-button"
					aria-label="Rename picklist"
					title="Rename picklist"
					onclick={beginRenameTitle}>{text}</button
				>{/if}
		{:else}{text}{/if}
	{/snippet}
	{#snippet actions()}{#if desktop && library && admin}<Button onclick={create}
				>Create picklist</Button
			>
		{:else if showLiveDraft}<Button
				variant="secondary"
				onclick={() => (liveDraft = false)}>Back to picklist</Button
			>
		{:else if desktop && !editing && !teamPage && current}
			<div class="picklist-actions">
				<IconButton
					label="Export CSV"
					variant="tertiary"
					disabled={!showWorkspace || !workspaceView}
					onclick={() => workspaceView?.exportCsv()}
				>
					{#snippet icon()}<Icon name="download" size={24} />{/snippet}
				</IconButton>
				{#if session.event && store.partition && admin && current.access !== 'none' && (current.source !== 'workspace' || current.canShare)}<Button
						onclick={openDraft}>Live draft</Button
					>{/if}
				{#if admin && session.data.kind === 'api' && session.event && current.access !== 'none' && current.teams.length && session.user?.team && store.canCompare(current, session.event.id)}
					{#key localPartition}<PartnerMerge
							eventId={session.event.id}
							teams={current.teams}
							listName={current.name}
							ownTeam={session.user.team}
							onmerged={() => {
								store.loaded = false;
								void store
									.load(session.data, session.user, session.event!.id)
									.catch((e) => (error = String(e)));
							}}
						/>{/key}
				{/if}

				{#if showWorkspace && (admin || current.source === 'workspace') && current.access !== 'none'}
					<Button
						variant="secondary"
						onclick={openSharing}
						disabled={!workspaceView}>Share</Button
					>
				{/if}

				<IconButton
					label="Refresh metrics"
					variant="tertiary"
					disabled={!workspaceView}
					onclick={() => {
						refreshCount++;
						workspaceView?.refreshMetrics();
					}}
				>
					{#snippet icon()}{#key refreshCount}<span
								class:refresh-spin={refreshCount > 0}
								><Icon name="refresh" size={24} /></span
							>{/key}{/snippet}
				</IconButton>
			</div>
		{:else if library && admin}<IconButton
				label="Create picklist"
				variant="tertiary"
				onclick={create}
				>{#snippet icon()}<img
						src="/design-assets/6a11d.svg"
						width="20"
						height="20"
						alt=""
					/>{/snippet}</IconButton
			>{:else if !desktop && !editing && current}<IconButton
				label="Picklist settings"
				variant="tertiary"
				onclick={() => (settings = true)}
				>{#snippet icon()}<img
						src="/design-assets/f1391.svg"
						width="24"
						height="24"
						alt=""
					/>{/snippet}</IconButton
			>{/if}{/snippet}
	<div
		class="picklists-view"
		class:desktop
		class:workspaceMode={(showWorkspace || showLiveDraft) && !!current}
	>
		{#if error}<p role="alert" class="notice danger">
				{error}
			</p>{/if}{#if notice}<p role="status" class="notice">{notice}</p>{/if}
		{#if library}
			<div class="picklist-search">
				<SearchField
					label="Search picklists"
					placeholder="Search picklists"
					bind:value={query}
				/>
			</div>
			<div class="picklist-split">
				<section class="picklist-panel" aria-label="Workspace picklists">
					{#if desktop}<h2>Workspace picklists</h2>{/if}
					{#each rows as item (item.id)}
						<div class="library-list-entry">
							<button class="list-row" onclick={() => choose(item.id)}>
								{#if desktop}<span class="picklist-row-icon"
										><Icon name={iconFor(item.id)} size={23} /></span
									>{/if}
								<span class="text"
									><strong>{item.name}</strong><small>{item.byline}</small
									></span
								>
								{#if desktop && item.unlocked === false}<small>Locked</small
									>{/if}
								{#if !desktop || !admin}<img
										src="/design-assets/111c6.svg"
										width="16"
										height="16"
										alt=""
									/>{/if}
							</button>
							{#if desktop && admin}
								<Menu label={'Picklist menu for ' + item.name}>
									{#snippet trigger(attrs)}<button
											{...attrs}
											class="library-menu-button"
											aria-label={'Picklist menu for ' + item.name}
											title="Picklist actions"
											><Icon name="more_horiz" size={22} /></button
										>{/snippet}
									<MenuItem
										label="Duplicate"
										disabled={busy || !session.event}
										onclick={() => duplicateFromLibrary(item.id)}
										>{#snippet icon()}<Icon
												name="content_copy"
												size={18}
											/>{/snippet}</MenuItem
									>
									<MenuItem
										label="Delete"
										disabled={busy || !store.canDeleteLocal(item.id)}
										onclick={() => askDelete(item.id)}
									>
										{#snippet icon()}<Icon name="delete" size={18} />{/snippet}
									</MenuItem>
								</Menu>
							{/if}
						</div>
					{/each}
					{#if !rows.length}<EmptyState
							title={query ? 'No matching picklists' : 'No picklists yet'}
							body={desktop
								? undefined
								: admin
									? 'Create a picklist to compare your event teams.'
									: 'Picklists shared with your team appear here.'}
						/>{/if}
				</section>
				{#if desktop}
					<aside
						class="picklist-panel picklist-context"
						aria-label="Tournament and workspace"
					>
						<h2>{session.event?.name ?? 'Tournament'}</h2>
						<dl>
							<div>
								<dt>Workspace</dt>
								<dd>
									{session.user?.team ? 'Team ' + session.user.team : 'No team'}
								</dd>
							</div>
						</dl>
					</aside>
				{/if}
			</div>
		{:else if editing}
			{#if !admin}<EmptyState
					title="Read-only access"
					body="An Admin creates or changes picklists."
				/>{:else}<div class="fields picklist-edit">
					<div class="picklist-name">
						<TextField label="Name" bind:value={name} />
						{#if desktop}<PicklistIconPicker
								value={draftIcon}
								onchange={(icon) => (draftIcon = icon)}
							/>{/if}
					</div>
					<h2>Metric weights</h2>
					{#if desktop}<div
							class="criteria-buttons"
							aria-label="Round criteria presets"
						>
							{#each Object.entries(roundCriteria) as [round, criteria]}
								<Button
									variant="secondary"
									onclick={() => {
										weights = {
											...criteriaWeights(round as keyof typeof roundCriteria),
											...Object.fromEntries(
												customWeights.map((item) => [
													'custom:' + item.id,
													item.weight,
												]),
											),
										};
									}}>{criteria.label}</Button
								>
							{/each}
						</div>{/if}
					{#each picklistWeights as metric (metric.path)}
						{@const weight = weights[metric.localizedName] ?? 3}
						<label class="weight">
							<span>{metric.localizedName}</span>
							<output>{weight}</output>
							<span
								class="weight-control"
								class:platform-appearance={appleNativeAppearance}
								style:--weight-progress={weightPosition(weight)}
							>
								<input
									type="range"
									min={minWeight}
									max={maxWeight}
									step="1"
									aria-label={metric.localizedName}
									value={weight}
									oninput={(event) => {
										const next = event.currentTarget.valueAsNumber;
										if (next === weight) return;
										weights = { ...weights, [metric.localizedName]: next };
										if (event.isTrusted) tickSelection();
									}}
								/>
								{#if !appleNativeAppearance}
									<span class="weight-rail" aria-hidden="true">
										<span class="weight-fill"></span>
										<span class="weight-thumb"></span>
									</span>
								{/if}
							</span>
						</label>
					{/each}
					{#if canLoadRatings}<section
							class="custom-weights"
							aria-label="Custom form weights"
						>
							<h2>Custom form weights</h2>
							<Button
								variant="secondary"
								disabled={ratingsLoading}
								onclick={refreshRatings}
								>{ratingsLoaded
									? 'Reload form ratings'
									: 'Load form ratings'}</Button
							>
							{#if ratingsLoading}<small role="status"
									>Loading authorized ratings…</small
								>
							{:else if ratingsError}<small role="alert">{ratingsError}</small>
							{:else if ratingsLoaded && availableRatings.length && customWeights.length < 8}
								<Select
									label="Add form rating weight"
									items={[
										{ value: '', label: 'Choose rating' },
										...availableRatings
											.filter(
												(item) =>
													!customWeights.some(
														(weight) => weight.id === item.id,
													),
											)
											.map((item) => ({ value: item.id, label: item.label })),
									]}
									bind:value={() => '', (value) => addCustomWeight(value ?? '')}
								/>
							{:else if ratingsLoaded && !availableRatings.length}<small
									>No event-scoped ratings are available.</small
								>{/if}
							{#each customWeights as weight (weight.id)}
								<div class="custom-weight-row">
									<label class="weight"
										><span>{customWeightLabel(weight.id, ratings)}</span><output
											>{weight.weight}</output
										>
										<span
											class="weight-control"
											style:--weight-progress={weightPosition(weight.weight)}
										>
											<input
												type="range"
												min="1"
												max="10"
												step="1"
												aria-label={customWeightLabel(weight.id, ratings)}
												value={weight.weight}
												oninput={(event) =>
													(weights = {
														...weights,
														['custom:' + weight.id]:
															event.currentTarget.valueAsNumber,
													})}
											/>
										</span>
									</label>
									<Button
										variant="secondary"
										onclick={() => removeCustomWeight(weight.id)}>Remove</Button
									>
								</div>
							{/each}
							{#if customWeights.length}<small
									>Server-calculated weights · Teams missing any selected rating
									have no score · Saved on this device</small
								>{/if}
						</section>{/if}
					<section
						class="ranking-preview"
						aria-label="Weighted ranking preview"
					>
						<h2>Weighted ranking preview</h2>
						{#if store.editingPicklist && current?.unlocked}
							<small>Saving weights won’t change your manual order.</small>
						{/if}
						{#if preview?.rankings.teams.length}
							<!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard users can scroll the ranking list.) -->
							<ol aria-label="Ranked teams" tabindex="0">
								{#each preview.rankings.teams as number (number)}
									<li data-team={number}>
										<span>{number}</span>
										<strong>{shown(preview.rankings.scores[number])}</strong>
									</li>
								{/each}
							</ol>
						{:else}
							<p role="status">
								{!hasWeight
									? 'Set at least one weight above zero.'
									: previewStatus === 'loading'
										? 'Recalculating…'
										: previewStatus === 'error'
											? 'Ranking preview unavailable.'
											: 'No team data to rank.'}
							</p>
						{/if}
					</section>
				</div>{/if}
		{:else if teamPage && current}
			{@const selectedTeam = session.roster?.find(
				(team) => team.number === store.picklistTeam,
			)}
			{@const standing = session.standings.find(
				(row) => row.team.number === store.picklistTeam,
			)}
			{@const contribution = current.contributions?.find(
				(row) => row.teamNumber === store.picklistTeam,
			)}
			<div class="picklist-team-layout">
				<div class="picked-team" use:teamColor={selectedTeam?.number ?? 0}>
					{#if selectedTeam?.branding.logo}<img
							src={selectedTeam.branding.logo}
							width="38"
							height="38"
							alt=""
						/>{/if}
					<h2>
						<strong>{store.picklistTeam}</strong><span
							>{teamName(store.picklistTeam)}</span
						>
					</h2>
					{#if standing}<span class="picked-standing"
							><strong>#{standing.rank ?? '—'}</strong><small
								>{standing.record ?? '—'}</small
							></span
						>{/if}
				</div>
				<section class="weighted-summary">
					<div>
						<span>Weighted Score</span><strong
							>{shown(current.scores?.[store.picklistTeam])}</strong
						>
					</div>
					{#if contribution}<div class="weighted-parts">
							{#each contribution.zScoresWeighted as item}<span
									><strong>{shown(item.result)}</strong><small
										>{picklistWeights.find(
											(metric) => metric.path === item.type,
										)?.localizedName ?? item.type}</small
									></span
								>{/each}
						</div>{/if}
				</section>
				<section class="picklist-team-breakdowns">
					<h2 class="breakdowns-title">Breakdowns</h2>
					{#if contribution}{#each contribution.zScoresWeighted as item}<button
								class="contribution-row"
								onclick={() =>
									onaction({ type: 'lookup.team', team: store.picklistTeam })}
								><span
									>{item.type.startsWith('custom:')
										? customWeightLabel(item.type.slice(7), ratings)
										: (picklistWeights.find(
												(metric) => metric.path === item.type,
											)?.localizedName ?? item.type)}</span
								><strong>{shown(item.result)}</strong><img
									src="/design-assets/ee233.svg"
									width="16"
									height="16"
									alt=""
								/></button
							>{/each}{:else}<p class="notice">
							Per-metric contribution details are unavailable for this snapshot.
						</p>{/if}
				</section>
			</div>
		{:else if showLiveDraft}
			{#key localPartition + ':' + draftShared}<DesktopLiveDraft
					partition={localPartition}
					sharedPartition={store.partition +
						':' +
						(session.event?.id ?? 'no-event')}
					ourTeam={session.user?.team ?? undefined}
					eventId={session.event?.id ?? ''}
					shared={draftShared}
					teams={current?.teams ?? []}
					roster={session.roster}
					{qualificationOrder}
					scores={current?.scores}
					{assessments}
					context={liveContext}
					editable={canPlan}
				/>{/key}
		{:else if showWorkspace && current}
			{#key localPartition}<DesktopPicklistWorkspace
					bind:this={workspaceView}
					{session}
					{current}
					partition={localPartition}
					preferencesPartition={store.partition}
					performancePalette={colorMode}
					{onaction}
					onupdated={updateWorkspace}
					onduplicate={duplicateWorkspace}
				/>{/key}
		{:else if desktop && current}
			<EmptyState
				title="Select a tournament"
				body="Picklist metrics require an active tournament."
			/>
		{:else if current}
			{#if desktop}<div class="picklist-results-toolbar">
					<div class="picklist-search">
						<SearchField
							label="Search teams"
							placeholder="Search teams"
							bind:value={teamQuery}
						/>
					</div>
					<div class="compare-selector">
						<Select
							label="Compare permitted picklist"
							items={[
								{ value: '', label: 'No comparison' },
								...comparisonOptions.map((item) => ({
									value: item.id,
									label: item.name,
								})),
							]}
							bind:value={
								() => compareId, (value) => void compareWith(value ?? '')
							}
						/>
					</div>
					<small
						>{current.unlocked
							? canReorder
								? 'Editing order'
								: 'Clear search and sort to reorder'
							: 'Locked order'} · {current.teams.length}
						{current.teams.length === 1 ? 'team' : 'teams'}</small
					>
				</div>{/if}
			{#if desktop && comparing}<p role="status" class="notice">
					Loading comparison…
				</p>{/if}
			{#if desktop && compareError}<p role="alert" class="notice danger">
					{compareError}
				</p>{/if}
			{#if desktop}<p class="local-label">
					Tiers and DNP reasons are local to this device. Comparisons use only
					picklists available to your account.
				</p>{/if}
			{#if canLoadRatings}
				<section class="rating-toolbar" aria-label="Custom form analysis">
					<Button
						variant="secondary"
						disabled={ratingsLoading}
						onclick={refreshRatings}
						>{ratingsLoaded
							? 'Reload form ratings'
							: 'Load form ratings'}</Button
					>
					{#if ratingsLoading}<small role="status"
							>Loading authorized form ratings…</small
						>
					{:else if ratingsError}<small role="alert">{ratingsError}</small>
					{:else if ratingsLoaded && availableRatings.length}
						<Select
							label="Form rating"
							items={[
								{ value: '', label: 'No form rating' },
								...availableRatings.map((item) => ({
									value: item.id,
									label: item.label,
								})),
							]}
							bind:value={() => ratingId, (value) => selectRating(value ?? '')}
						/>
					{:else if ratingsLoaded}<small role="status"
							>No event-scoped numeric form ratings for these teams.</small
						>{/if}
					{#if rating}<small
							>{rating.target === 'match'
								? 'Mean of match averages'
								: 'Mean of event pit observations'} · Sample counts shown · Reference
							only</small
						>{/if}
				</section>
			{/if}
			<div class="picklist-table-region">
				<table
					class:unlocked={current?.unlocked}
					onpointermove={moveDrag}
					onpointerup={(e) => finishDrag(e)}
					onpointercancel={(e) => finishDrag(e, true)}
					onlostpointercapture={(e) => finishDrag(e, true)}
				>
					<thead
						><tr
							><th
								scope="col"
								aria-sort={desktop ? direction('rank') : undefined}
								>{#if desktop}{@render sortHeader(
										'rank',
										'Rank',
									)}{:else}Rank{/if}</th
							><th
								scope="col"
								aria-sort={desktop ? direction('team') : undefined}
								>{#if desktop}{@render sortHeader(
										'team',
										'Team',
									)}{:else}Team{/if}</th
							><th
								scope="col"
								aria-sort={desktop ? direction('score') : undefined}
								>{#if desktop}{@render sortHeader(
										'score',
										'Pick score',
									)}{:else}Score{/if}</th
							>{#if desktop}
								<th scope="col" aria-sort={direction('event-rank')}
									>{@render sortHeader('event-rank', 'Event rank')}</th
								><th scope="col" aria-sort={direction('record')}
									>{@render sortHeader('record', 'Record')}</th
								><th scope="col" aria-sort={direction('rp')}
									>{@render sortHeader('rp', 'RP')}</th
								><th scope="col" aria-sort={direction('avg')}
									>{@render sortHeader('avg', 'Avg. score')}</th
								><th scope="col" aria-sort={direction('played')}
									>{@render sortHeader('played', 'Played')}</th
								>
								{#each availableMetrics as metric (metric.path)}
									<th
										scope="col"
										title={metric.localizedName + ' (standardized)'}
										aria-sort={direction(metric.path)}
										>{@render sortHeader(
											metric.path,
											metric.localizedName + ' (z)',
										)}</th
									>
								{/each}
								<th scope="col" aria-sort={direction('tier')}
									>{@render sortHeader('tier', 'Tier')}</th
								><th scope="col" aria-sort={direction('dnp')}
									>{@render sortHeader('dnp', 'DNP reason')}</th
								>
								{#if rating}
									<th
										scope="col"
										aria-sort={direction('custom-rating')}
										title={rating.label}
										>{@render sortHeader('custom-rating', 'Form rating')}</th
									>
									<th scope="col" aria-sort={direction('rating-samples')}
										>{@render sortHeader(
											'rating-samples',
											'Rating samples',
										)}</th
									>
								{/if}
								{#if compareId && !comparing && !compareError}<th
										scope="col"
										aria-sort={direction('partner')}
										>{@render sortHeader('partner', 'Partner rank')}</th
									><th scope="col" aria-sort={direction('delta')}
										>{@render sortHeader('delta', 'Δ rank')}</th
									>{/if}
							{/if}{#if current.unlocked && admin}<th scope="col">Move</th
								>{/if}</tr
						></thead
					><tbody
						>{#each rankedRows as { number, index } (number)}<tr
								class:own-team={desktop && number === session.user?.team}
								class:dnp={desktop && !!assessments[number]?.dnpReason}
								data-team={number}
								class:dragging={dragged === number}
								draggable={desktop ? canReorder : !!current.unlocked && admin}
								ondragstart={(e) => {
									if (!admin || !current.unlocked || (desktop && !canReorder)) {
										e.preventDefault();
										return;
									}
									dragged = number;
									e.dataTransfer?.setData('text/plain', String(number));
									if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
								}}
								ondragend={() => {
									if (pointerId === null) dragged = undefined;
								}}
								ondragover={(e) => {
									if (admin && current.unlocked && (!desktop || canReorder))
										e.preventDefault();
								}}
								ondrop={() => {
									if (admin && dragged && (!desktop || canReorder)) {
										store.moveTeam(dragged, number);
										store.persist();
									}
									dragged = undefined;
								}}
								onkeydown={(e) => {
									if (
										admin &&
										current.unlocked &&
										(!desktop || canReorder) &&
										e.altKey &&
										['ArrowUp', 'ArrowDown'].includes(e.key)
									) {
										e.preventDefault();
										const target =
											current.teams[index + (e.key === 'ArrowUp' ? -1 : 1)];
										if (target !== undefined) store.moveTeam(number, target);
									}
								}}
								tabindex={current.unlocked && admin ? 0 : undefined}
								><td>{index + 1}</td><td
									><button
										class="team-button"
										use:teamColor={number}
										onclick={() => {
											store.picklistTeam = number;
											onaction({
												type: 'navigation.open',
												route: 'picklists.team',
											});
										}}
										>{#if session.roster?.find((team) => team.number === number)?.branding.logo}<img
												src={session.roster?.find(
													(team) => team.number === number,
												)?.branding.logo}
												width="38"
												height="38"
												alt=""
											/>{/if}<span
											>{number}<small>{teamName(number)}</small></span
										></button
									></td
								><td class="score"
									>{shown(current.scores?.[number])}{#if !desktop}<img
											src="/design-assets/ef89b.svg"
											width="16"
											height="16"
											alt=""
										/>{/if}</td
								>{#if desktop}
									{@const standing = standingByTeam.get(number)}
									<td>{standing?.rank ?? '—'}</td>
									<td>{standing?.record ?? '—'}</td>
									<td>{standing?.rankingPoints ?? '—'}</td>
									<td>{shown(standing?.averageScore ?? undefined)}</td>
									<td>{standing?.played ?? '—'}</td>
									{#each availableMetrics as metric (metric.path)}
										<td
											>{shown(
												contributionsByTeam.get(number)?.get(metric.path),
											)}</td
										>
									{/each}
									<td
										>{#if canPlan}<button
												class="assessment"
												aria-label={'Edit tier and DNP reason for ' + number}
												onclick={() => editAssessment(number)}
												>{assessments[number]?.tier || '—'}</button
											>{:else}{assessments[number]?.tier || '—'}{/if}</td
									>
									<td class="dnp-reason"
										>{assessments[number]?.dnpReason || '—'}</td
									>
									{#if rating}
										{@const sample = rating.teams.get(number)}
										<td>{sample ? shown(sample.mean) : '—'}</td>
										<td
											>{sample
												? rating.target === 'match'
													? `${sample.matches} matches · ${sample.observations} ratings`
													: `${sample.observations} ratings`
												: '—'}</td
										>
									{/if}
									{#if compareId && !comparing && !compareError}
										{@const delta = rankDelta(
											ownRanks.get(number),
											compareRanks.get(number),
										)}
										<td>{compareRanks.get(number) ?? '—'}</td><td
											>{delta === null
												? '—'
												: delta > 0
													? '+' + delta
													: delta}</td
										>
									{/if}
								{/if}{#if current.unlocked && admin}<td
										><div class="move-controls">
											<button
												class="drag-handle"
												aria-label={`Drag team ${number} to reorder`}
												aria-pressed={dragged === number}
												disabled={desktop && !canReorder}
												onpointerdown={(e) => startDrag(number, e)}
												ondragstart={(e) => {
													e.preventDefault();
													e.stopPropagation();
												}}><span aria-hidden="true">⠿</span></button
											><button
												aria-label={`Move ${number} up`}
												disabled={index === 0 || (desktop && !canReorder)}
												onclick={() =>
													store.moveTeam(number, current.teams[index - 1])}
												><Icon name="arrow_up" size={18} /></button
											><button
												aria-label={`Move ${number} down`}
												disabled={index === current.teams.length - 1 ||
													(desktop && !canReorder)}
												onclick={() =>
													store.moveTeam(number, current.teams[index + 1])}
												><Icon name="arrow_down" size={18} /></button
											>
										</div></td
									>{/if}</tr
							>{/each}</tbody
					>
				</table>
			</div>
			{#if desktop && teamQuery && current.teams.length && !rankedRows.length}
				<EmptyState title="No matching teams" />
			{/if}
			{#if !current.teams.length}<EmptyState
					title="No team data"
					body="Teams appear when observations are available for this event."
				/>{/if}{#if !desktop && current.unlocked && admin}<Button
					disabled={busy}
					onclick={saveOrder}>Save order</Button
				>{/if}
		{:else}<EmptyState
				title="Picklist unavailable"
				body="It may have been removed or is no longer shared."
			/>{/if}
	</div>
	{#snippet footer()}{#if teamPage && current}<Button
				onclick={() =>
					onaction({ type: 'lookup.team', team: store.picklistTeam })}
				>View in Team Lookup</Button
			><Button
				variant="secondary"
				onclick={() =>
					onaction({
						type: 'navigation.open',
						route: 'scouting.matches.team',
						params: { team: String(store.picklistTeam) },
					})}>View matches</Button
			>{:else if editing && admin}<Button
				disabled={busy}
				onclick={() =>
					run(async () => {
						const title = name.trim();
						if (!title) throw new Error('Enter a picklist name.');
						if (!hasWeight)
							throw new Error('Set at least one weight above zero.');
						const snapshot = weights;
						const eventId = session.event?.id;
						const target = store.editingPicklist ? current : undefined;
						const rankings =
							preview?.weights === snapshot
								? preview.rankings
								: await store.getWeightedRankings(session.data, snapshot);
						if (!editing || eventId !== session.event?.id) return;
						store.weights = snapshot;
						if (target) {
							target.name = title;
							target.weights = copy(snapshot);
							store.applyRankings(target, rankings);
						} else store.addPicklist(title, false, rankings);
						if (desktop && store.picklist)
							setPicklistIcon(store.picklist.id, draftIcon);
						store.persist();
						onaction({
							type: 'navigation.open',
							route: store.picklist?.unlocked
								? 'picklists.unlocked'
								: 'picklists.detail',
							params: { list: store.picklistId },
						});
					})}
				>{store.editingPicklist ? 'Save changes' : 'Create Picklist'}</Button
			>{/if}{/snippet}
</Page>
<Dialog bind:open={draftModeOpen} title="Live draft">
	<p>
		Practice privately on this device, or record the tournament's alliance
		selection with your team. Team draft shares the pick order and recorded
		selections with team members, not your private notes.
	</p>
	{#snippet actions()}
		<Button variant="secondary" onclick={() => enterDraft(false)}
			>Practice locally</Button
		>
		<Button onclick={() => enterDraft(true)}>Team draft</Button>
	{/snippet}
</Dialog>
<Dialog bind:open={sharingOpen} title="Share picklist">
	{#if current}
		<p>Team {session.user?.team} · {current.name}</p>
		<PicklistSharing
			bind:permissions={sharingPermissions}
			members={sharingMembers}
			editable={sharingEditable && !sharingBusy}
			loading={sharingLoading}
		/>
	{/if}
	{#if sharingError}<p role="alert">{sharingError}</p>{/if}
	{#snippet actions()}
		<Button variant="tertiary" onclick={() => (sharingOpen = false)}
			>{sharingEditable ? 'Cancel' : 'Done'}</Button
		>
		{#if sharingEditable}<Button
				disabled={sharingBusy || sharingLoading}
				onclick={publishPicklist}>Save permissions</Button
			>{/if}
	{/snippet}
</Dialog>
<Dialog bind:open={iconPickerOpen} title="Picklist icon">
	{#if current}<PicklistIconPicker
			value={iconFor(current.id)}
			onchange={(icon) => setPicklistIcon(current!.id, icon)}
		/>{/if}
	{#snippet actions()}<Button
			variant="tertiary"
			onclick={() => (iconPickerOpen = false)}>Done</Button
		>{/snippet}
</Dialog>
{#if !desktop}<Dialog bind:open={settings} title="Picklist settings"
		>{#if current}<div class="fields">
				{#if admin && current.source !== 'workspace'}<Button
						variant="secondary"
						onclick={() => {
							if (connectedList)
								store.addPicklist(current.name + ' copy', true);
							name = store.picklist!.name;
							draftIcon = iconFor(current.id);
							weights = copy(store.picklist!.weights);
							store.editingPicklist = true;
							settings = false;
							onaction({ type: 'navigation.open', route: 'picklists.create' });
						}}
						>{connectedList
							? 'Edit a local copy'
							: 'Edit weights and name'}</Button
					><Button
						variant="secondary"
						onclick={() => {
							settings = false;
							confirmation = current.unlocked ? 'reset' : 'unlock';
						}}
						>{current.unlocked
							? 'Reset to weighted order'
							: 'Unlock Picklist'}</Button
					><Button
						variant="secondary"
						onclick={() =>
							run(async () => {
								await store.share(session.data, session.user?.role);
								notice = 'Shared with team';
								settings = false;
							})}>Share with team</Button
					><Button
						variant="secondary"
						onclick={() => {
							store.addPicklist(current.name + ' copy', true);
							store.persist();
							settings = false;
						}}>Duplicate</Button
					><Button
						variant="danger"
						disabled={current.source === 'shared' ||
							current.source === 'mutable'}
						onclick={() => {
							settings = false;
							confirmation = 'delete';
						}}>Delete picklist</Button
					>{/if}{#if !desktop}<Button variant="secondary" onclick={exportList}
						>Export CSV</Button
					>{/if}
			</div>{/if}{#snippet actions()}<Button
				variant="tertiary"
				onclick={() => (settings = false)}>Done</Button
			>{/snippet}</Dialog
	>
{/if}
<Dialog
	open={!!confirmation}
	onclose={() => (confirmation = null)}
	title={confirmation === 'unlock'
		? 'Unlock picklist?'
		: confirmation === 'reset'
			? 'Reset manual order?'
			: 'Delete picklist?'}
	><p>
		{confirmation === 'unlock'
			? 'This freezes the current weighted order into a manually editable snapshot.'
			: confirmation === 'reset'
				? 'Your manual changes will be replaced by the current weighted order.'
				: 'Delete ' +
					(store.picklists.find((p) => p.id === (deleteTarget ?? current?.id))
						?.name ?? 'this picklist') +
					'? Shared picklists cannot be deleted.'}
	</p>
	{#snippet actions()}<Button
			variant="tertiary"
			onclick={() => (confirmation = null)}>Cancel</Button
		><Button
			variant={confirmation === 'delete' ? 'danger' : 'primary'}
			onclick={() =>
				run(async () => {
					if (!admin) throw new Error('Read-only access.');
					if (confirmation === 'delete') {
						const target = deleteTarget ?? current?.id;
						if (!target || !store.deleteLocal(target))
							throw new Error('Shared picklists cannot be deleted.');
						deleteTarget = undefined;
						confirmation = null;
						onaction({ type: 'navigation.open', route: 'picklists.list' });
						return;
					}
					if (current) {
						if (confirmation === 'unlock') {
							if (session.data.kind === 'api' && current.source === 'shared')
								store.addPicklist(current.name + ' manual', true);
							store.picklist!.unlocked = true;
						}
						if (confirmation === 'reset') {
							await store.analyze(session.data);
							store.resetOrder();
						}

						store.persist();
						onaction({
							type: 'navigation.open',
							route: current.unlocked
								? 'picklists.unlocked'
								: 'picklists.detail',
							params: { list: store.picklistId },
						});
					}
					confirmation = null;
				})}
			>{confirmation === 'unlock'
				? 'Unlock'
				: confirmation === 'reset'
					? 'Reset'
					: 'Delete'}</Button
		>{/snippet}</Dialog
>

{#snippet sortHeader(key: string, label: string)}
	<button class="sort-header" onclick={() => sortColumn(key)}
		>{label}
		<Icon
			name={direction(key) === 'ascending'
				? 'arrow_up'
				: direction(key) === 'descending'
					? 'arrow_down'
					: 'arrow_up_down'}
			size={14}
		/></button
	>
{/snippet}
<Dialog
	open={assessmentTeam !== null}
	onclose={() => (assessmentTeam = null)}
	title={'Team ' + (assessmentTeam ?? '') + ' — assessment'}
>
	<Select
		label="Tier"
		items={tiers.map((tier) => ({ value: tier, label: tier || 'No tier' }))}
		bind:value={() => draftTier, (value) => (draftTier = (value ?? '') as Tier)}
	/>
	<TextField label="Do not pick reason" bind:value={draftReason} />
	{#snippet actions()}<Button
			variant="secondary"
			onclick={() => (assessmentTeam = null)}>Cancel</Button
		><Button disabled={!canPlan} onclick={saveAssessment}
			>Save assessment</Button
		>{/snippet}
</Dialog>

<style>
	.refresh-spin {
		display: inline-flex;
		animation: refresh-spin 0.45s ease-in-out;
	}
	@keyframes refresh-spin {
		to {
			transform: rotate(360deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.refresh-spin {
			animation: none;
		}
	}

	.picklist-title-icon,
	.picklist-row-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.title-editable,
	.picklist-name-button {
		cursor: pointer;
		background: transparent;
		border: 0;
		padding: 0;
		border-radius: 4px;
		font: inherit;
		color: inherit;
		text-align: left;
	}
	.title-editable:hover,
	.picklist-name-button:hover {
		background: var(--mg-hover, #ffffff0c);
	}
	.picklist-name-button {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.picklist-title-input {
		font: inherit;
		line-height: inherit;
		color: inherit;
		background: var(--mg-surface, #292929);
		outline: 1px solid var(--mg-primary, #b59aff);
		border: 0;
		border-radius: 4px;
		padding: 0 4px;
		min-width: 120px;
		width: 100%;
		max-width: 420px;
	}

	.picklist-name {
		display: grid;
		gap: 12px;
	}
	.library-list-entry {
		display: flex;
		align-items: center;
		gap: 4px;
		min-width: 0;
	}
	.library-list-entry .list-row {
		flex: 1;
		min-width: 0;
	}
	.library-menu-button {
		background: transparent;
		border: 0;
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		color: var(--mg-fg-secondary, #b7b7b7);
		border-radius: 5px;
	}
	.library-menu-button:hover {
		background: var(--mg-hover, #ffffff0c);
	}
	:global(.mg2-menu[aria-label^='Picklist menu for ']) {
		box-shadow: none;
		width: max-content;
		min-width: 140px;
	}

	.custom-weights {
		display: grid;
		gap: 10px;
		margin-bottom: 16px;
	}
	.custom-weight-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 12px;
	}

	.rating-toolbar {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 12px;
		margin-bottom: 12px;
	}
	.rating-toolbar small {
		font-size: 12px;
		color: var(--mg-fg-secondary, #b7b7b7);
	}

	.criteria-buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-bottom: 12px;
	}
	.compare-selector {
		min-width: 200px;
	}
	.local-label {
		font-size: 12px;
		color: var(--mg-fg-secondary, #b7b7b7);
		margin: 0 0 8px;
	}
	.sort-header,
	.assessment {
		font: inherit;
		color: inherit;
		border: 0;
		background: none;
		cursor: pointer;
		white-space: nowrap;
		padding: 0;
	}
	.sort-header :global(svg) {
		opacity: 0.65;
	}
	.assessment {
		min-width: 32px;
		text-align: left;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.dnp .team-button {
		text-decoration: line-through;
	}
	.dnp-reason {
		max-width: 220px;
		white-space: normal;
		overflow-wrap: anywhere;
	}

	.move-controls {
		display: grid;
		grid-template-columns: 28px 24px;
		grid-template-rows: 22px 22px;
		width: 52px;
	}
	.move-controls button {
		color: inherit;
		background: transparent;
		min-width: 24px;
		padding: 0;
	}
	.move-controls .drag-handle {
		grid-row: 1 / 3;
		min-width: 28px;
	}
	.drag-handle {
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
		cursor: grab;
		min-width: 32px;
		min-height: 44px;
		font-size: 24px;
	}
	.drag-handle[aria-pressed='true'] {
		cursor: grabbing;
		color: var(--mg-primary, #b59aff);
	}
	tr.dragging {
		outline: 1px solid var(--mg-primary, #b59aff);
		outline-offset: -1px;
		background: #b59aff14;
	}
	.team-button {
		border-radius: 7px;
	}

	.picked-team {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 62px;
		margin-bottom: 10px;
	}
	.picked-team h2 {
		flex: 1;
		display: grid;
		margin: 0;
		min-width: 0;
	}
	.picked-team h2 strong {
		font:
			500 28px/36px Heebo,
			sans-serif;
	}
	.picked-team h2 span {
		font:
			400 18px/26px Heebo,
			sans-serif;
	}
	.picked-standing {
		display: grid;
		text-align: end;
	}
	.picked-standing strong {
		font:
			500 20px/26px Heebo,
			sans-serif;
	}
	.weighted-summary {
		border: 1px solid #424242;
		border-radius: 7px;
		background: #292929;
		overflow: hidden;
	}
	.weighted-summary > div:first-child {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px;
		min-height: 40px;
	}
	.weighted-summary strong {
		font:
			500 16px/21px Heebo,
			sans-serif;
	}
	.weighted-parts {
		display: flex;
		overflow: auto;
	}
	.weighted-parts > span {
		flex: 1;
		min-width: 70px;
		display: grid;
		padding: 7px 12px;
		background: #424242;
		border-right: 2px solid #292929;
	}
	.weighted-parts > span:first-child {
		background: #b59aff;
		color: #1f1f1f;
	}
	.weighted-parts small {
		color: inherit;
	}
	.breakdowns-title {
		margin: 10px 0;
		font:
			500 20px/32px Heebo,
			sans-serif;
	}
	.contribution-row {
		display: flex;
		width: 100%;
		gap: 10px;
		align-items: center;
		margin: 10px 0;
		min-height: 46px;
		padding: 10px 14px;
		border: 1px solid #424242;
		border-radius: 7px;
		background: #292929;
		color: inherit;
		text-align: start;
	}
	.contribution-row span {
		flex: 1;
		font:
			400 14px/21px Heebo,
			sans-serif;
	}
	.contribution-row strong {
		font:
			500 18px/26px Heebo,
			sans-serif;
	}

	table {
		border-spacing: 0 10px;
		border-collapse: separate;
	}
	table thead th {
		padding: 0 5px;
		border: 0;
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
	tbody td {
		height: 52px;
		padding: 0;
		border: 0;
	}
	tbody td:first-child {
		width: 43px;
		font:
			500 28px/36px Heebo,
			sans-serif;
		padding-left: 10px;
	}
	tbody td:nth-child(2) {
		background: #292929;
		border: 1px solid #424242;
		border-right: 0;
		border-radius: 7px 0 0 7px;
	}
	tbody td.score {
		width: 82px;
		background: #292929;
		border: 1px solid #424242;
		border-left: 0;
		border-radius: 0 7px 7px 0;
		text-align: end;
		padding-right: 10px;
		white-space: nowrap;
		font:
			500 28px/36px Heebo,
			sans-serif;
	}
	tbody td.score img {
		margin-left: 4px;
	}
	.team-button img {
		flex-shrink: 0;
		border-radius: 4px;
	}
	.team-button span {
		display: grid;
		min-width: 0;
	}
	.team-button small {
		font:
			400 10px/15px Heebo,
			sans-serif;
		white-space: nowrap;
		text-overflow: ellipsis;
		overflow: hidden;
		max-width: 145px;
	}

	.picklist-name {
		order: -2;
	}
	.ranking-preview {
		order: -1;
		position: sticky;
		top: 0;
		z-index: 1;
		padding: 12px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		background: var(--mg-surface, #292929);
	}
	.ranking-preview h2 {
		margin: 0 0 6px;
	}
	.ranking-preview ol {
		display: grid;
		max-height: 95px;
		overflow-y: auto;
		margin: 4px 0 0;
		padding-inline: 22px 8px;
		list-style: decimal;
		font-variant-numeric: tabular-nums;
	}
	.ranking-preview li {
		display: list-item;
		padding: 4px 0;
	}
	.ranking-preview li strong {
		float: inline-end;
	}
	.ranking-preview p {
		margin: 0;
	}
	.weight {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: center;
		gap: 3px 10px;
		min-height: 52px;
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
	/* Mirror Apple's capsule on the web and other native platforms while
	   keeping the system-styled range on iOS/macOS Tauri. */
	.weight-control {
		--weight-thumb-width: 32px;
		--weight-thumb-height: 21px;
		--weight-track: #545056;
		--weight-fill: var(--mg-primary, #b59aff);
		--weight-knob: #faf7ff;
		position: relative;
		grid-column: 1 / -1;
		height: 44px;
	}
	.weight-control input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
	}
	.weight-control:not(.platform-appearance) input {
		appearance: none;
		-webkit-appearance: none;
		padding: 0;
		border: 0;
		opacity: 0;
		cursor: pointer;
	}
	.weight-control.platform-appearance {
		height: 24px;
	}
	.platform-appearance input {
		accent-color: var(--mg-primary, #b59aff);
	}
	/* Align the native hit/drag geometry with the painted thumb. Do not
	   combine vendor pseudo-elements; one unknown selector drops the rule. */
	.weight-control:not(.platform-appearance) input::-webkit-slider-thumb {
		appearance: none;
		-webkit-appearance: none;
		width: var(--weight-thumb-width);
		height: var(--weight-thumb-height);
		border: 0;
	}
	.weight-control:not(.platform-appearance) input::-moz-range-thumb {
		width: var(--weight-thumb-width);
		height: var(--weight-thumb-height);
		border: 0;
	}
	.weight-rail {
		position: absolute;
		inset-inline: calc(var(--weight-thumb-width) / 2);
		top: 50%;
		height: 6px;
		transform: translateY(-50%);
		border-radius: 999px;
		pointer-events: none;
	}
	/* The rail spans the full width; its value line is inset by half the thumb. */
	.weight-rail::before {
		content: '';
		position: absolute;
		inset-block: 0;
		inset-inline: calc(var(--weight-thumb-width) / -2);
		border-radius: inherit;
		background: var(--weight-track);
	}
	.weight-fill {
		position: absolute;
		inset: 0;
		inset-inline-start: calc(var(--weight-thumb-width) / -2);
		inline-size: calc(var(--weight-progress) + var(--weight-thumb-width) / 2);
		border-radius: inherit;
		background: var(--weight-fill);
	}
	.weight-thumb {
		position: absolute;
		top: 50%;
		transform: translateY(-50%);
		border-radius: 999px;
		inset-inline-start: var(--weight-progress);
		width: var(--weight-thumb-width);
		height: var(--weight-thumb-height);
		margin-inline-start: calc(var(--weight-thumb-width) / -2);
		background: var(--weight-knob);
		box-shadow:
			0 2px 5px rgb(0 0 0 / 38%),
			inset 0 0 0 1px rgb(255 255 255 / 55%);
	}
	.weight input:focus-visible + .weight-rail .weight-thumb {
		outline: 2px solid var(--weight-fill);
		outline-offset: 3px;
	}
	@media (forced-colors: active) {
		.weight-rail {
			--weight-track: GrayText;
			--weight-fill: Highlight;
			--weight-knob: CanvasText;
			forced-color-adjust: none;
		}
	}
	table {
		width: 100%;
		border-collapse: separate;
		text-align: start;
		font:
			400 14px/20px Roboto,
			sans-serif;
	}
	th,
	td {
		text-align: start;
		padding: 10px 6px;
		border-bottom: 0;
	}
	th {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-weight: 400;
	}
	.team-button {
		display: flex;
		align-items: center;
		gap: 7px;
		min-height: 50px;
		min-width: 90px;
		text-align: start;
		padding: 6px;
		background: linear-gradient(
			90deg,
			color-mix(in srgb, var(--team-primary, #292929) 45%, #292929),
			#292929
		);
		color: inherit;
	}
	td > button {
		background: transparent;
		color: inherit;
		min-width: 32px;
		min-height: 44px;
	}
	.fields {
		display: grid;
		gap: 14px;
	}
	tr[draggable='true'] {
		cursor: grab;
	}

	.picklists-view.workspaceMode {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
	}
	.picklist-actions {
		display: flex;
		gap: 8px;
	}
	.desktop .picklist-search {
		max-width: 300px;
	}
	.desktop .picklist-split,
	.desktop .picklist-team-layout {
		display: grid;
		align-items: start;
		grid-template-columns: minmax(0, 2fr) minmax(195px, 1fr);
		gap: 20px;
		margin-top: 18px;
	}
	.desktop .picklist-panel,
	.desktop .picklist-team-breakdowns,
	.desktop .picklist-edit,
	.desktop .weighted-summary {
		padding: 16px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 12px;
		background: var(--mg-surface, #252525);
	}
	.desktop .picklist-panel h2,
	.desktop .picklist-team-breakdowns h2 {
		margin: 0 0 12px;
		font:
			500 20px/28px Roboto,
			sans-serif;
	}
	.desktop .picklist-panel .list-row {
		min-height: 48px;
	}
	.desktop .picklist-panel .list-row:hover,
	.desktop .contribution-row:hover {
		background: var(--mg-control-selected, #373737);
	}
	.desktop .picklist-context dl {
		margin: 0;
	}
	.desktop .picklist-context dd {
		margin: 4px 0 0;
	}
	.desktop .picklist-context dt {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 13px;
	}
	.desktop .picklist-results-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin: 0 0 18px;
	}
	.desktop .picklist-table-region {
		overflow-x: auto;
		max-height: calc(100dvh - 214px);
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 10px;
		background: var(--mg-surface, #252525);
		scrollbar-width: thin;
	}
	.desktop table {
		width: 100%;
		min-width: 690px;
		border-collapse: separate;
		border-spacing: 0;
	}
	.desktop table th {
		z-index: 2;
		top: 0;
		position: sticky;
		background: #2b2a30;
	}
	.desktop table :is(th, td) {
		height: 38px;
		border: 0;
		border-bottom: 1px solid var(--mg-line-subtle, #353535);
		border-radius: 0;
		padding: 4px 10px;
		text-align: start;
		white-space: nowrap;
		font:
			400 13px/18px Roboto,
			sans-serif;
		font-variant-numeric: tabular-nums;
	}
	.desktop tbody tr {
		--picklist-row: #242427;
	}
	.desktop tbody tr:nth-child(even) {
		--picklist-row: #26262a;
	}
	.desktop tbody tr.own-team {
		--picklist-row: #2d2936;
	}
	.desktop tbody tr:hover {
		--picklist-row: #323237;
	}
	.desktop tbody td,
	.desktop tbody td.score {
		background: var(--picklist-row);
	}
	.desktop tbody td.score {
		font-weight: 600;
		color: #ded4ee;
	}
	.desktop table :is(td, th):first-child {
		position: sticky;
		left: 0;
		min-width: 58px;
		width: 58px;
	}
	.desktop table :is(td, th):nth-child(2) {
		position: sticky;
		left: 58px;
	}
	.desktop table :is(th):nth-child(-n + 2) {
		z-index: 3;
	}
	.desktop tbody td:nth-child(-n + 2) {
		z-index: 1;
	}
	.desktop .team-button {
		min-height: 29px;
		padding: 0;
		background: transparent;
	}
	.desktop .team-button span {
		display: flex;
		align-items: baseline;
		gap: 8px;
	}
	.desktop .team-button img {
		width: 21px;
		height: 21px;
	}
	.desktop .team-button small {
		max-width: 170px;
		font:
			400 12px/18px Roboto,
			sans-serif;
	}
	.desktop .move-controls {
		display: flex;
		align-items: center;
		width: auto;
	}
	.desktop .drag-handle {
		min-height: 30px;
		font-size: 20px;
	}
	.desktop .picklist-edit {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(190px, 1fr);
		column-gap: 24px;
	}
	.desktop .picklist-edit > :not(.ranking-preview) {
		grid-column: 1;
		margin-block: 0;
	}
	.desktop .ranking-preview {
		grid-column: 2;
		grid-row: 1 / span 4;
		align-self: start;
		order: 0;
	}
	.desktop .ranking-preview ol {
		max-height: 280px;
	}
	.desktop .picked-team {
		grid-column: 1 / -1;
		margin: 0;
	}
	.desktop .picklist-team-breakdowns {
		grid-column: 1;
		grid-row: 2;
	}
	.desktop .weighted-summary {
		grid-column: 2;
		grid-row: 2;
	}
	.desktop .weighted-parts {
		flex-wrap: wrap;
	}
</style>
