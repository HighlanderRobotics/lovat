<script lang="ts">
	import { fitNoteColumns } from './column-sizing.ts';
	import { onMount, tick, untrack } from 'svelte';
	import {
		Button,
		Dialog,
		TextField,
		SearchField,
		Select,
		IconButton,
		Menu,
		MenuItem,
		MenuSeparator,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import Icon from '#lib/components/Icon.svelte';
	import { toast } from '#lib/toast.svelte.ts';
	import {
		performanceRange,
		performanceBackground,
		lowerIsBetter,
		recordScore,
		type PerformancePalette,
	} from './performance-colors.ts';
	import {
		deriveCustomRatings,
		loadCustomRatings,
	} from '../custom-form-metrics.ts';
	import {
		formColumnsFor,
		formColumnId,
		formColumnDescriptor,
		formColumnHeading,
		formMetricSamples,
		withFormMetricCells,
		type FormColumns,
	} from './form-columns.ts';
	import type { DraftTeamContext } from '../live-draft.ts';
	import TeamLogo from '#lib/shared/components/TeamLogo.svelte';
	import {
		makePicklistPreview,
		sampleCriteria,
		sampleNote,
	} from './preview.ts';
	import type { DashboardSession } from '#lib/app/session.svelte.ts';
	import type { AppAction } from '#lib/app/actions.ts';
	import type { Picklist } from '../store.svelte.ts';
	import type { EventSchedule } from '#lib/data/model.ts';
	import type { RobotSeries } from '#lib/api/comparison-types.ts';
	import { readRobotSeries } from '#lib/api/comparison.ts';
	import {
		formatCell,
		type ComparisonRow,
	} from '#lib/features/strategy/comparison/model.ts';
	import {
		loadDraft,
		saveDraft,
		downloadText,
		csvCell,
	} from '#lib/shared/workspace/storage.ts';
	import {
		activeLease,
		mergeDraftOrder,
		moveOrder,
		newWorkspace,
		noteColumnLabel,
		noteDraftChanged,
		orderedTableColumns,
		readWorkspace,
		type PicklistPermissions,
		defaultPermissions,
		workspaceHistory,
		workspaceRevision,
		writeWorkspace,
		type Workspace,
		type WorkspaceRecord,
	} from './collaboration.ts';
	import {
		buildPicklistMetricRows,
		defaultPicklistColumns,
		filterPicklistRows,
		normalizePicklistColumns,
		parsePicklistTeamCsv,
		picklistMetricColumns,
		picklistMetricGroups,
		picklistMetricHeading,
		type MetricPickerGroup,
		scorePicklistRows,
	} from './metrics.ts';
	import PicklistTeamInspector from './PicklistTeamInspector.svelte';
	import PicklistNotePreview from './PicklistNotePreview.svelte';
	import PicklistMetricDetails from './PicklistMetricDetails.svelte';
	import PicklistScoreDetails from './PicklistScoreDetails.svelte';
	import { tiers, type Tier, type Assessments } from '../planning.ts';

	let {
		session,
		current,
		partition,
		preferencesPartition,
		performancePalette = 'off',
		onaction,
		onupdated,
		onduplicate,
	}: {
		session: DashboardSession;
		current: Picklist;
		partition: string;
		preferencesPartition: string;
		performancePalette?: PerformancePalette;
		onaction: (a: AppAction) => void;
		onupdated: (
			doc: Workspace,
			shared: boolean,
			order: number[],
			scores: Record<number, number | undefined>,
		) => void;
		onduplicate: (doc: Workspace, order: number[]) => void;
	} = $props();
	const eventId = $derived(session.event?.id ?? '');
	const admin = $derived(session.user?.role === 'admin');
	const roster = $derived(session.roster ?? []);
	const clientId = crypto.randomUUID();
	const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
	let shared = $state(untrack(() => current.source === 'workspace'));
	let access = $state(untrack(() => current.access));
	let canShare = $state(untrack(() => current.canShare));
	let revoked = $state(false);
	let doc = $state<Workspace>(
		untrack(() => {
			const fallback = newWorkspace(
				eventId,
				current.id,
				current.name,
				current.teams,
				roster.map((t) => t.number),
				clientId,
			);
			fallback.mode = current.unlocked ? 'manual' : 'weighted';
			// A legacy manual/weighted snapshot can be copied without silently
			// replacing its algorithm. Custom workspace criteria are explicit.

			if (shared) return fallback;
			const previous = loadDraft<Workspace | null>(
				partition,
				'workspace-table',
				null,
			);
			if (previous?.id === fallback.id)
				return { ...previous, clientId, leases: {} };
			const assessment = loadDraft<Assessments>(
				partition,
				'picklist-assessments',
				{},
			);
			fallback.assessments = Object.fromEntries(
				Object.entries(assessment).filter(([n]) =>
					fallback.teams.includes(Number(n)),
				),
			);
			return fallback;
		}),
	);
	let revision = $state('new'),
		ready = $state(untrack(() => !shared)),
		pending = $state(false),
		error = $state(''),
		refreshError = $state('');
	let leaseNow = $state(Date.now());
	let mounted = true,
		generation = 0,
		polling = false;
	let localHistory = $state<Workspace[]>(
		untrack(() => loadDraft(partition, 'workspace-history', [])),
	);
	let history = $state<{ revision: string; createdAt: string }[]>([]);
	let historyOpen = $state(false),
		historyLoading = $state(false);
	let personal = $state(false);
	let moveToastsMuted = $state(
		untrack(() =>
			loadDraft(preferencesPartition, 'picklist-move-toasts-muted', false),
		),
	);
	function setMoveToastsMuted(muted: boolean) {
		moveToastsMuted = muted;
		const failure = saveDraft(
			preferencesPartition,
			'picklist-move-toasts-muted',
			muted,
		);
		if (failure) toast.error(failure);
	}
	function movedToast(message: string, undo: () => void) {
		if (moveToastsMuted || !mounted) return;
		toast.show(message, {
			duration: 10000,
			action: { label: 'Undo', run: undo },
			secondaryAction: {
				label: "Don't show again",
				run: () => setMoveToastsMuted(true),
			},
		});
	}
	const same = (a: unknown, b: unknown) =>
		JSON.stringify(a) === JSON.stringify(b);
	function undoUnavailable() {
		toast.error('The order has changed. Undo is no longer available.');
	}
	let personalOrder = $state<number[]>(
		untrack(() => loadDraft(partition, 'workspace-personal-order', [])),
	);
	let schedule = $state<EventSchedule>();
	let series = $state<RobotSeries>();
	let statsError = $state(''),
		statsLoading = $state(false);
	let reload = $state(0);
	let query = $state(''),
		dnpMode = $state<'all' | 'exclude' | 'only'>('all'),
		filterTier = $state('');
	let sort = $state(''),
		ascending = $state(true),
		recent = $state('4');
	let menuOpen = $state(false);
	let selected = $state<number | null>(null),
		compare = $state<number[]>([]);
	let dragging = $state<number | null>(null);
	let dragOver = $state<number | null>(null);
	let rowMotion = $state<Record<string, number>>({});
	let columnMotion = $state<Record<string, number>>({});
	type DragSlot = { id: string; start: number; size: number };
	type DragGeometry = {
		slots: DragSlot[];
		scrollStart: number;
		start: number;
		size: number;
		source: number;
	};
	function dragGeometry(
		selector: string,
		key: 'column' | 'team',
		axis: 'x' | 'y',
		id: string,
	): DragGeometry | null {
		const scroll = workspaceElement?.querySelector('.table-wrap');
		if (!scroll) return null;
		const slots = Array.from(
			scroll.querySelectorAll<HTMLElement>(selector),
		).map((el) => {
			const rect = el.getBoundingClientRect();
			return {
				id: el.dataset[key]!,
				start: axis === 'x' ? rect.left : rect.top,
				size: axis === 'x' ? rect.width : rect.height,
			};
		});
		const source = slots.findIndex((slot) => slot.id === id);
		if (source < 0) return null;
		return {
			slots,
			source,
			scrollStart: axis === 'x' ? scroll.scrollLeft : scroll.scrollTop,
			start: slots[source].start,
			size: slots[source].size,
		};
	}
	function dragMotion(
		geometry: DragGeometry,
		delta: number,
		pointerStart: number,
	) {
		const { slots, source, size } = geometry;
		const center = pointerStart + delta;
		const target = slots.reduce(
			(best, slot, i) =>
				Math.abs(slot.start + slot.size / 2 - center) <
				Math.abs(slots[best].start + slots[best].size / 2 - center)
					? i
					: best,
			source,
		);
		const shifts: Record<string, number> = { [slots[source].id]: delta };
		for (let i = Math.min(source, target); i <= Math.max(source, target); i++)
			if (i !== source) shifts[slots[i].id] = target > source ? -size : size;
		return { target: slots[target].id, shifts };
	}
	let hold: {
		id: number;
		x: number;
		y: number;
		timer: ReturnType<typeof setTimeout>;
	} | null = null;
	let suppressedClick: HTMLElement | null = null;
	let suppressionTimer: ReturnType<typeof setTimeout> | undefined;
	function startHold(event: PointerEvent) {
		if (
			event.button !== 0 ||
			!(event.currentTarget instanceof HTMLElement) ||
			(event.target instanceof Element &&
				event.target.closest('textarea,input,.row-grip'))
		)
			return;
		cancelHold();
		const target = event.currentTarget,
			x = event.clientX,
			y = event.clientY;
		hold = {
			id: event.pointerId,
			x,
			y,
			timer: setTimeout(() => {
				hold = null;
				suppressedClick = target;
				clearTimeout(suppressionTimer);

				target.dispatchEvent(
					new MouseEvent('contextmenu', {
						bubbles: true,
						cancelable: true,
						clientX: x,
						clientY: y,
						button: 2,
					}),
				);
			}, 500),
		};
	}
	function cancelHold(event?: PointerEvent) {
		if (!hold || (event && hold.id !== event.pointerId)) return;
		clearTimeout(hold.timer);
		hold = null;
	}
	function moveHold(event: PointerEvent) {
		if (
			hold &&
			hold.id === event.pointerId &&
			Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 6
		)
			cancelHold(event);
	}
	function releaseHold(event: PointerEvent) {
		cancelHold(event);
		if (suppressedClick) {
			clearTimeout(suppressionTimer);
			suppressionTimer = setTimeout(() => (suppressedClick = null), 300);
		}
	}
	function suppressHeldClick(event: MouseEvent) {
		if (suppressedClick === event.currentTarget) {
			event.preventDefault();
			event.stopImmediatePropagation();
			suppressedClick = null;
		}
	}
	let pointerDrag: {
		id: number;
		team: number;
		x: number;
		y: number;
		moved: boolean;
		geometry: DragGeometry;
	} | null = null;
	let metricDetail = $state<{ team: number; column: string } | null>(null);
	function toggleMetric(team: number, column: string) {
		metricDetail =
			metricDetail?.team === team && metricDetail.column === column
				? null
				: { team, column };
	}

	let rowMenu = $state<{ team: number; x: number; y: number } | null>(null);
	let rowMenuElement: HTMLDivElement | undefined = $state();
	let workspaceElement: HTMLElement | undefined = $state();
	let restoreOpen = $state(false);
	const removed = $derived(doc.removedTeams ?? []);

	let addColumnOpen = $state(false);
	let addCategory = $state<'root' | 'lovat' | 'tba' | 'forms'>('root');
	let placingColumn = $state<{
		id: string;
		name: string;
		question?: string;
		statistic?: string;
		x: number;
		y: number;
		index: number | null;
	} | null>(null);
	let suppressPlacementUntil = 0;
	function beginColumnPlacement(id: string, event?: MouseEvent) {
		if (
			!mayEdit ||
			!id ||
			doc.columns.includes(id) ||
			tableColumns.some((c) => c.id === id)
		)
			return;
		const summary = id === 'pick-score' || id === 'record';
		if (!summary && doc.columns.length >= 14) return;
		if (id === 'rank') {
			update({ columns: [...doc.columns, id] });
			return;
		}
		const descriptor =
			picklistMetricColumns.find((c) => c.id === id) ??
			formColumnDescriptor(id, formMetrics.columns);
		if (!summary && !descriptor) return;
		const heading =
			picklistMetricHeading(id) ?? formColumnHeading(id, formMetrics.columns);
		const add = workspaceElement
			?.querySelector('.add-column-button')
			?.getBoundingClientRect();
		const keyboard = !event || event.detail === 0;
		placingColumn = {
			id,
			name:
				heading?.name ??
				descriptor?.label ??
				(id === 'pick-score' ? 'Pick score' : 'Record'),
			question: heading?.question,
			statistic: heading?.statistic,
			x: keyboard ? (add?.left ?? 0) : event!.clientX,
			y: keyboard ? (add?.top ?? 0) : event!.clientY,
			index: keyboard ? tableColumns.length : null,
		};
	}
	function placementIndexAt(x: number, y: number) {
		const header = workspaceElement?.querySelector(
			'table[aria-label="Tournament picklist"] thead',
		);
		if (!header) return null;
		const add = header
			.querySelector('.add-column-button')
			?.getBoundingClientRect();
		const rect =
			header.querySelector('.team-col')?.getBoundingClientRect() ??
			header.getBoundingClientRect();
		const wrapper = workspaceElement
			?.querySelector('.table-wrap')
			?.getBoundingClientRect();
		if (
			y < rect.top ||
			y > rect.bottom ||
			!wrapper ||
			x < wrapper.left ||
			x > wrapper.right
		)
			return null;
		// The pinned add control always means append, even when other
		// columns extend beyond the visible portion of the scroll area.
		if (add && x >= add.left && x <= add.right) return tableColumns.length;
		const fixed = header.querySelector('.team-col')?.getBoundingClientRect();
		if (fixed && x < fixed.right) return 0;
		const items = Array.from(
			header.querySelectorAll<HTMLElement>('th[data-column]'),
		);
		for (let i = 0; i < items.length; i++) {
			const box = items[i].getBoundingClientRect();
			if (x < box.left + box.width / 2) return i;
		}
		return items.length;
	}
	function movePlacement(event: PointerEvent) {
		if (!placingColumn) return;
		const index = placementIndexAt(event.clientX, event.clientY);
		placingColumn = {
			...placingColumn,
			x: event.clientX,
			y: event.clientY,
			index,
		};
	}
	function placePendingColumn(index: number) {
		const item = placingColumn;
		if (!item || !mayEdit) return;
		const next = tableColumns.map((c) => c.id);
		if (next.includes(item.id)) {
			placingColumn = null;
			return;
		}
		const summary = item.id === 'pick-score' || item.id === 'record';
		if (!summary && doc.columns.length >= 14) {
			placingColumn = null;
			return;
		}
		next.splice(Math.max(0, Math.min(index, next.length)), 0, item.id);
		const cols = summary ? [...doc.columns] : [...doc.columns, item.id];
		placingColumn = null;
		update({ columns: cols, columnOrder: next });
	}
	function placementPointerDown(event: PointerEvent) {
		if (!placingColumn || event.button !== 0) return;
		const index = placementIndexAt(event.clientX, event.clientY);
		if (index === null) return;
		event.preventDefault();
		event.stopPropagation();
		suppressPlacementUntil = Date.now() + 400;
		placePendingColumn(index);
	}
	function suppressPlacementClick(event: MouseEvent) {
		if (Date.now() > suppressPlacementUntil) return;
		suppressPlacementUntil = 0;
		event.preventDefault();
		event.stopImmediatePropagation();
	}
	function placementKey(event: KeyboardEvent) {
		if (!placingColumn) return false;
		if (event.key === 'Escape') {
			placingColumn = null;
			event.preventDefault();
			return true;
		}
		if (event.key === 'Enter') {
			event.preventDefault();
			placePendingColumn(placingColumn.index ?? tableColumns.length);
			return true;
		}
		if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
			event.preventDefault();
			placingColumn = {
				...placingColumn,
				index: Math.max(
					0,
					Math.min(
						tableColumns.length,
						(placingColumn.index ?? tableColumns.length) +
							(event.key === 'ArrowLeft' ? -1 : 1),
					),
				),
			};
			return true;
		}
		return false;
	}
	let formMetrics = $state.raw<FormColumns>({ forms: [], columns: {} });
	let formMetricsLoading = $state(false),
		formMetricsError = $state('');
	const needsFormRatings = $derived(
		addCategory === 'forms' ||
			(placingColumn !== null && formColumnId.test(placingColumn.id)) ||
			doc.columns.some((id) => formColumnId.test(id)) ||
			doc.criteria.some((c) => formColumnId.test(c.metric)),
	);
	$effect(() => {
		const need = needsFormRatings,
			scope = eventId,
			data = session.data,
			user = session.user,
			refresh = reload;
		void refresh;
		if (!need || !scope || user?.role !== 'admin') return;
		let alive = true;
		untrack(() => {
			formMetrics = { forms: [], columns: {} };
			formMetricsLoading = true;
			formMetricsError = '';
			void (async () => {
				try {
					const ratings =
						data.kind === 'api'
							? await loadCustomRatings(
									data,
									scope,
									() =>
										alive &&
										mounted &&
										session.event?.id === scope &&
										session.user?.team === user.team &&
										session.user?.email === user.email,
									true,
								)
							: await (async () => {
									await session.forms.load(data, user);
									const [schedule, teams] = await Promise.all([
										data.listSchedule(scope),
										data.listTeams(scope),
									]);
									return deriveCustomRatings(
										scope,
										schedule,
										session.forms.definitions,
										teams.map((t) => t.number),
										true,
									);
								})();
					const definitions = await formColumnsFor(ratings);
					if (
						alive &&
						mounted &&
						session.event?.id === scope &&
						session.user?.team === user.team &&
						session.user?.email === user.email
					)
						formMetrics = definitions;
				} catch (error) {
					if (alive && mounted)
						formMetricsError =
							error instanceof Error
								? error.message
								: 'Could not load form ratings.';
				} finally {
					if (alive && mounted) formMetricsLoading = false;
				}
			})();
		});
		return () => {
			alive = false;
		};
	});
	let addMetricGroup = $state<MetricPickerGroup | null>(null);
	let addFormId = $state<string | null>(null);
	const selectedForm = $derived(
		formMetrics.forms.find((form) => form.id === addFormId),
	);
	const availableForms = $derived(
		formMetrics.forms.filter((form) =>
			form.questions.some((group) =>
				group.options.some((option) => !doc.columns.includes(option.id)),
			),
		),
	);
	function selectForm(event: MouseEvent, id: string) {
		event.preventDefault();
		addFormId = id;
		addMetricGroup = null;
		void focusAddMenu();
	}
	function backToForms(event: MouseEvent) {
		event.preventDefault();
		addFormId = null;
		addMetricGroup = null;
		void focusAddMenu();
	}
	const sourceGroups = $derived(
		addCategory === 'root'
			? []
			: addCategory === 'forms'
				? (selectedForm?.questions ?? [])
				: picklistMetricGroups(
						addCategory === 'lovat' ? 'scouting' : 'official',
					),
	);
	const availableGroups = $derived(
		sourceGroups.filter((group) =>
			group.options.some((option) => !doc.columns.includes(option.id)),
		),
	);
	async function focusAddMenu() {
		await tick();
		document
			.querySelector<HTMLElement>(
				'[role="menu"][aria-label="Add column"] [role="menuitem"]:not(:disabled)',
			)
			?.focus();
	}
	function selectMetricGroup(event: MouseEvent, group: MetricPickerGroup) {
		if (group.options.length === 1) {
			beginColumnPlacement(group.options[0].id, event);
			return;
		}
		event.preventDefault();
		addMetricGroup = group;
		void focusAddMenu();
	}
	function statisticIcon(label: string) {
		const icons: Record<string, string> = {
			Average: 'bar_chart',
			'Recent average': 'schedule',
			Median: 'compare_arrows',
			'Standard deviation': 'swap_vert',
			Maximum: 'arrow_up',
			Minimum: 'arrow_down',
			'Observed matches': 'format_list_numbered',
			'Observed ratings': 'assignment',
			'Coverage (%)': 'check_circle',
			'Recent − overall': 'compare_arrows',
		};
		return icons[label] ?? 'add';
	}
	function groupIcon(group: MetricPickerGroup) {
		if (addCategory === 'forms') return 'assignment';
		const id = group.id.toLowerCase();
		if (id.includes('defense')) return 'shield';
		if (id.includes('time') || id.includes('rate')) return 'schedule';
		if (id.includes('climb')) return 'arrow_up';
		if (id.includes('score') || id.includes('points')) return 'bar_chart';
		if (id.includes('rank') || id === 'played') return 'format_list_numbered';
		if (id.includes('coverage') || id.includes('win')) return 'check_circle';
		if (id.includes('driver') || id.includes('accuracy')) return 'star';
		return 'compare_arrows';
	}
	function backToMetrics(event: MouseEvent) {
		event.preventDefault();
		addMetricGroup = null;
		void focusAddMenu();
	}
	let addNotesOpen = $state(false);
	$effect(() => {
		if (!addColumnOpen) {
			addCategory = 'root';
			addFormId = null;
			addMetricGroup = null;
		}
	});
	async function selectAddCategory(
		event: MouseEvent,
		category: typeof addCategory,
	) {
		event.preventDefault();
		addCategory = category;
		addFormId = null;
		addMetricGroup = null;
		await tick();
		document
			.querySelector<HTMLElement>(
				'[role="menu"][aria-label="Add column"] [role="menuitem"]:not(:disabled)',
			)
			?.focus();
	}
	function openAddNote() {
		let n = 1;
		while (
			doc.noteColumns.some(
				(c) => noteColumnLabel(c.name) === (n === 1 ? 'Notes' : 'Notes ' + n),
			)
		)
			n++;
		newColumn = n === 1 ? 'Notes' : 'Notes ' + n;
		addNotesOpen = true;
	}
	let columnsOpen = $state(false),
		layoutName = $state(''),
		newColumn = $state(''),
		criterion = $state('');
	const possibleNoteName = $derived(
		!!newColumn.trim() &&
			doc.noteColumns.length < 8 &&
			!doc.noteColumns.some(
				(c) =>
					noteColumnLabel(c.name) ===
					noteColumnLabel(newColumn.trim().slice(0, 60)),
			),
	);
	let noteKey = $state(''),
		noteText = $state(''),
		noteBase = $state(''),
		noteOpen = $state(false);
	let noteInput: HTMLTextAreaElement | undefined = $state();
	const noteConflict = $derived(
		noteOpen && noteDraftChanged(noteBase, doc.notes[noteKey], noteText),
	);

	let assessmentTeam = $state<number | null>(null),
		tier = $state<Tier>(''),
		dnp = $state('');
	let importOpen = $state(false),
		csvText = $state('');
	const mayEdit = $derived(
		(shared ? access === 'edit' || (access === undefined && admin) : admin) &&
			ready &&
			!pending &&
			roster.length > 0 &&
			!revoked,
	);
	const columns = $derived(
		normalizePicklistColumns(doc.columns).flatMap((id) => {
			const column =
				picklistMetricColumns.find((c) => c.id === id) ??
				formColumnDescriptor(id, formMetrics.columns);
			return column ? [column] : [];
		}),
	);
	const showEventRank = $derived(columns.some((c) => c.id === 'rank'));
	const tableColumns = $derived(
		orderedTableColumns(
			doc,
			columns.map((c) => c.id),
		).map((id) => {
			const note = doc.noteColumns.find((c) => c.id === id);
			const metric = columns.find((c) => c.id === id);
			return {
				id,
				label: note
					? noteColumnLabel(note.name)
					: id === 'pick-score'
						? 'Pick score'
						: id === 'record'
							? 'Record'
							: metric?.id === 'scout:reportCoverage'
								? 'Coverage'
								: (metric?.label ?? id),
				kind: note
					? 'note'
					: id === 'pick-score'
						? 'score'
						: id === 'record'
							? 'record'
							: 'metric',
				note,
				metric,
				heading: metric
					? (picklistMetricHeading(metric.id) ??
						formColumnHeading(metric.id, formMetrics.columns))
					: undefined,
			};
		}),
	);
	let minimizedColumns = $state<string[]>(
		untrack(() => {
			const stored = loadDraft<unknown>(partition, 'minimized-columns', []);
			return Array.isArray(stored)
				? stored.filter((id): id is string => typeof id === 'string')
				: [];
		}),
	);
	function isMinimized(id: string) {
		return minimizedColumns.includes(id);
	}
	function setMinimized(id: string, minimized: boolean) {
		minimizedColumns = minimized
			? [...new Set([...minimizedColumns, id])]
			: minimizedColumns.filter((c) => c !== id);
		saveDraft(partition, 'minimized-columns', minimizedColumns);
	}
	async function toggleMinimized(id: string) {
		const next = !isMinimized(id);
		if (
			next &&
			noteOpen &&
			noteKey.endsWith(':' + id) &&
			!(await closeNote(true))
		)
			return;
		if (next && metricDetail?.column === id) metricDetail = null;
		setMinimized(id, next);
		await tick();
		workspaceElement
			?.querySelector<HTMLElement>(
				'th[data-column="' + CSS.escape(id) + '"] .column-title',
			)
			?.focus();
	}
	let columnMenu = $state<{ id: string; x: number; y: number } | null>(null);
	let columnMenuElement: HTMLDivElement | undefined = $state();
	let columnDragging = $state('');
	let columnTarget = $state('');
	let columnPointer: {
		id: number;
		column: string;
		x: number;
		y: number;
		moved: boolean;
		geometry: DragGeometry;
		element: HTMLElement;
	} | null = null;
	let pendingNoteRemoval = $state('');
	let noteRemoveOpen = $state(false);
	const noteRemovalLabel = $derived(
		noteColumnLabel(
			doc.noteColumns.find((c) => c.id === pendingNoteRemoval)?.name ?? 'Notes',
		),
	);
	const noteRemovalCount = $derived(
		Object.keys(doc.notes).filter((k) => k.endsWith(':' + pendingNoteRemoval))
			.length,
	);
	function resizeNote(el: HTMLTextAreaElement) {
		let width = -1;
		const resize = () => {
			el.style.height = 'auto';
			el.style.height =
				Math.ceil(el.scrollHeight + el.offsetHeight - el.clientHeight) + 'px';
		};
		const observer = new ResizeObserver(() => {
			if (el.clientWidth !== width) {
				width = el.clientWidth;
				resize();
			}
		});
		observer.observe(el);
		el.addEventListener('input', resize);
		resize();
		return {
			destroy() {
				observer.disconnect();
				el.removeEventListener('input', resize);
			},
		};
	}
	async function moveTableColumn(from: string, to: string) {
		if (!mayEdit || from === to) return;
		const next = tableColumns.map((c) => c.id);
		const i = next.indexOf(from),
			j = next.indexOf(to);
		if (i < 0 || j < 0) return;
		const previous = {
			columnOrder: doc.columnOrder ? [...doc.columnOrder] : undefined,
			columns: [...doc.columns],
			noteColumns: clone(doc.noteColumns),
		};
		const label = tableColumns[i].label;
		next.splice(i, 1);
		next.splice(j, 0, from);
		const rank = doc.columns.includes('rank') ? ['rank'] : [];
		const patch = {
			columnOrder: next,
			columns: [
				...rank,
				...next.filter((id) => doc.columns.includes(id)),
				...doc.columns.filter((id) => id !== 'rank' && !next.includes(id)),
			],
			noteColumns: next.flatMap(
				(id) => doc.noteColumns.find((c) => c.id === id) ?? [],
			),
		};
		if (await commit({ ...clone(doc), ...patch })) {
			movedToast(
				'Moved ' + label + ' from column ' + (i + 3) + ' to ' + (j + 3),
				async () => {
					if (
						!mounted ||
						!mayEdit ||
						!same(doc.columnOrder, patch.columnOrder) ||
						!same(doc.columns, patch.columns) ||
						!same(doc.noteColumns, patch.noteColumns)
					)
						return undoUnavailable();
					await commit({ ...clone(doc), ...previous });
				},
			);
		}
	}
	function shiftTableColumn(id: string, delta: number) {
		const index = tableColumns.findIndex((c) => c.id === id);
		const target = tableColumns[index + delta];
		if (target) moveTableColumn(id, target.id);
	}
	function startColumnDrag(event: PointerEvent, column: string) {
		if (
			placingColumn ||
			event.button !== 0 ||
			!(event.currentTarget instanceof HTMLElement)
		)
			return;
		startHold(event);
		if (!mayEdit) return;
		const geometry = dragGeometry('th[data-column]', 'column', 'x', column);
		if (!geometry) return;

		columnPointer = {
			geometry,
			element: event.currentTarget,
			id: event.pointerId,
			column,
			x: event.clientX,
			y: event.clientY,
			moved: false,
		};
	}
	function moveColumnDrag(event: PointerEvent) {
		if (!columnPointer || event.pointerId !== columnPointer.id) return;
		if (
			!columnPointer.moved &&
			Math.hypot(
				event.clientX - columnPointer.x,
				event.clientY - columnPointer.y,
			) < 4
		)
			return;
		if (!columnPointer.moved) {
			cancelHold();
			try {
				columnPointer.element.setPointerCapture?.(event.pointerId);
			} catch {
				/* a release may have raced the move */
			}
		}
		columnPointer.moved = true;
		columnDragging = columnPointer.column;
		const scroll = workspaceElement?.querySelector('.table-wrap');
		if (scroll) {
			const bounds = scroll.getBoundingClientRect();
			if (event.clientX > bounds.right - 35) scroll.scrollLeft += 16;
			else if (event.clientX < bounds.left + 35) scroll.scrollLeft -= 16;
		}
		const g = columnPointer.geometry;
		const motion = dragMotion(
			g,
			event.clientX -
				columnPointer.x +
				(scroll?.scrollLeft ?? g.scrollStart) -
				g.scrollStart,
			columnPointer.x,
		);
		columnTarget = motion.target;
		columnMotion = motion.shifts;
	}
	function finishColumnDrag(event?: PointerEvent, cancel = false) {
		if (!columnPointer || (event && event.pointerId !== columnPointer.id))
			return;
		const { column, moved, element } = columnPointer,
			target = columnTarget;
		columnPointer = null;
		columnDragging = '';
		columnTarget = '';
		columnMotion = {};
		if (moved) {
			suppressedClick = element;
			clearTimeout(suppressionTimer);
			suppressionTimer = setTimeout(() => (suppressedClick = null), 300);
		}
		if (!cancel && moved && target) moveTableColumn(column, target);
	}
	async function openColumnMenu(event: MouseEvent | KeyboardEvent, id: string) {
		event.preventDefault();
		rowMenu = null;
		cancelHold();
		if (columnPointer && !columnPointer.moved) columnPointer = null;
		const rect = (event.currentTarget as HTMLElement).getBoundingClientRect(),
			bounds = workspaceElement?.getBoundingClientRect();
		const context = event.type === 'contextmenu';
		const x =
			(context && 'clientX' in event ? event.clientX : rect.left) -
			(bounds?.left ?? 0);
		const y =
			(context && 'clientY' in event ? event.clientY : rect.bottom) -
			(bounds?.top ?? 0);
		columnMenu = {
			id,
			x: Math.max(8, Math.min(x, (bounds?.width ?? window.innerWidth) - 250)),
			y: Math.max(8, Math.min(y, (bounds?.height ?? window.innerHeight) - 260)),
		};
		await tick();
		columnMenuElement
			?.querySelector<HTMLElement>('button:not(:disabled)')
			?.focus();
	}
	function dismissColumnMenu(event?: PointerEvent) {
		if (event && columnMenuElement?.contains(event.target as Node)) return;
		columnMenu = null;
	}
	function columnMenuKeys(event: KeyboardEvent) {
		if (!columnMenu) return;
		if (event.key === 'Escape') {
			const id = columnMenu.id;
			columnMenu = null;
			workspaceElement
				?.querySelector<HTMLElement>(
					'th[data-column="' + CSS.escape(id) + '"] .column-title',
				)
				?.focus();
			event.preventDefault();
		}
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			const buttons = Array.from(
				columnMenuElement?.querySelectorAll<HTMLButtonElement>(
					'button:not(:disabled)',
				) ?? [],
			);
			if (buttons.length)
				buttons[
					(buttons.indexOf(document.activeElement as HTMLButtonElement) +
						(event.key === 'ArrowDown' ? 1 : -1) +
						buttons.length) %
						buttons.length
				]?.focus();
			event.preventDefault();
		}
	}
	function columnAction(action: (id: string) => void) {
		const id = columnMenu?.id;
		columnMenu = null;
		if (id) action(id);
	}
	function removeTableColumn(id: string) {
		if (!mayEdit) return;
		if (doc.noteColumns.some((c) => c.id === id)) {
			if (
				(noteOpen && noteKey.endsWith(':' + id)) ||
				activeNotes.some(([key]) => key.endsWith(':' + id))
			) {
				error = 'Finish active note edits before removing this column.';
				return;
			}
			pendingNoteRemoval = id;
			noteRemoveOpen = true;
			return;
		}
		if (sort === id) sort = '';
		if (metricDetail?.column === id) metricDetail = null;
		update({
			columns: doc.columns.filter((c) => c !== id),
			columnOrder: tableColumns.map((c) => c.id).filter((c) => c !== id),
		});
	}
	const enabledMetrics = $derived.by(() => {
		const requested = [
			...new Set(
				[...doc.columns, ...doc.criteria.map((c) => c.metric)].flatMap(
					(id) => picklistMetricColumns.find((c) => c.id === id)?.metric ?? [],
				),
			),
		];
		// Total details can show its phase averages without exceeding the API's request limit.
		if (requested.includes('totalPoints'))
			for (const metric of ['autoPoints', 'teleopPoints'])
				if (requested.length < 12 && !requested.includes(metric))
					requested.push(metric);
		return requested.sort();
	});

	const metricKey = $derived(enabledMetrics.join(','));
	const rosterKey = $derived(
		roster
			.map((t) => t.number)
			.sort((a, b) => a - b)
			.join(','),
	);
	const dataRows = $derived(
		withFormMetricCells(
			buildPicklistMetricRows(
				roster,
				session.standings,
				eventId,
				schedule,
				series,
				Number(recent),
			),
			[...doc.columns, ...doc.criteria.map((c) => c.metric)],
			formMetrics.columns,
			Number(recent),
		),
	);
	const scoreCriteria = $derived(
		doc.criteria.map((c) => ({
			id: c.metric,
			weight: Math.abs(c.weight),
			direction: c.weight < 0 ? ('lower' as const) : ('higher' as const),
		})),
	);
	const computed = $derived(scorePicklistRows(dataRows, scoreCriteria));

	const scores = $derived(
		doc.criteria.some((c) => c.weight !== 0)
			? computed
			: (current.scores ?? {}),
	);
	const fullOrder = $derived(
		mergeDraftOrder(
			doc.teams,
			roster.map((t) => t.number),
		),
	);
	const rankedAll = $derived(
		doc.mode === 'manual'
			? fullOrder
			: [...fullOrder].sort((a, b) => {
					const x = scores[a],
						y = scores[b];
					return x == null ? (y == null ? 0 : 1) : y == null ? -1 : y - x;
				}),
	);
	const ranked = $derived(rankedAll.filter((n) => !removed.includes(n)));
	const order = $derived(
		personal ? mergeDraftOrder(personalOrder, ranked) : ranked,
	);
	const rankMap = $derived(new Map(order.map((n, i) => [n, i + 1])));
	const rows = $derived(
		order.flatMap((n): ComparisonRow[] => {
			const row = dataRows.find((r) => r.team.number === n);
			return row
				? [
						{
							...row,
							cells: {
								...row.cells,
								'pick-score': { value: scores[n] ?? null },
							},
						},
					]
				: [];
		}),
	);
	const filtered = $derived(
		filterPicklistRows(rows, {
			search: query,
			pinned: doc.pinned,
			tiers: Object.fromEntries(
				Object.entries(doc.assessments).map(([n, a]) => [n, a.tier]),
			),
			dnp: Object.keys(doc.assessments)
				.filter((n) => doc.assessments[Number(n)]?.dnpReason)
				.map(Number),
			dnpMode,
			tier: filterTier,
			sort: sort || undefined,
			ascending,
		}),
	);
	const visible = $derived(
		noteOpen &&
			!filtered.some((row) => noteKey.startsWith(row.team.number + ':'))
			? [
					...filtered,
					...dataRows.filter((row) =>
						noteKey.startsWith(row.team.number + ':'),
					),
				]
			: filtered,
	);

	const activeNotes = $derived(
		Object.entries(doc.leases).filter(([, l]) => l.expiresAt > leaseNow),
	);
	const selectedRow = $derived(
		dataRows.find((r) => r.team.number === selected),
	);
	const compared = $derived(
		compare.flatMap((n) => dataRows.find((r) => r.team.number === n) ?? []),
	);
	const reorderable = $derived(mayEdit);
	const valueForColor = (id: string, row: ComparisonRow) =>
		id === 'pick-rank'
			? rankMap.get(row.team.number)
			: id === 'record'
				? (recordScore(
						session.standings.find(
							(x) => x.eventId === eventId && x.team.number === row.team.number,
						)?.record,
					) ??
					(row.cells.winRate?.value == null
						? null
						: row.cells.winRate.value / 100))
				: row.cells[id]?.value;
	const ranges = $derived(
		Object.fromEntries(
			[
				...new Set([
					'pick-rank',
					'pick-score',
					'record',
					...columns.map((c) => c.id),
				]),
			].map((id) => [
				id,
				performanceRange(rows.map((row) => valueForColor(id, row))),
			]),
		),
	);
	function color(id: string, value: number | null | undefined) {
		if (performancePalette === 'off') return undefined;
		return performanceBackground(
			value,
			ranges[id],
			lowerIsBetter(id, doc.criteria.find((c) => c.metric === id)?.weight),
			performancePalette,
		);
	}

	function setRecord(record: WorkspaceRecord) {
		if (record.value.id !== doc.id) throw new Error('Wrong picklist received');
		if (revision !== record.revision) {
			doc = record.value;
			revision = record.revision;
		}
		ready = true;
		shared = true;
		access = record.access;
		canShare = record.canShare;
		revoked = false;
		current.access = record.access;
		current.canShare = record.canShare;
		refreshError = '';
	}
	async function refresh() {
		if (!shared || pending || polling || !mounted) return;
		polling = true;
		const g = generation;
		try {
			const r = await readWorkspace(doc.id);
			if (!mounted || g !== generation || pending) return;
			if (!r) {
				revoked = true;
				current.access = 'none';
				current.teams = [];
				doc = newWorkspace(eventId, current.id, current.name, [], [], clientId);
				throw new Error('This picklist is no longer available to you.');
			}
			setRecord(r);
		} catch (e) {
			if (mounted && g === generation) {
				ready = false;
				refreshError = String(e instanceof Error ? e.message : e);
			}
		} finally {
			polling = false;
		}
	}
	onMount(() => {
		if (shared) void refresh();
		let timer = setInterval(() => {
			leaseNow = Date.now();
			void refresh();
		}, 2000);
		let renewal = setInterval(() => {
			if (
				noteOpen &&
				shared &&
				ready &&
				!pending &&
				activeLease(doc, noteKey)?.clientId === clientId
			)
				void leaseNote(noteKey);
		}, 45000);
		return () => {
			mounted = false;
			clearInterval(timer);
			clearInterval(renewal);
			generation++;
		};
	});
	$effect(() => {
		const scope = eventId,
			key = rosterKey,
			data = session.data,
			refreshRequest = reload;
		const requested = metricKey ? metricKey.split(',') : [];
		let alive = true;
		untrack(() => {
			schedule = undefined;
			series = undefined;
			statsError = '';
			statsLoading = true;
			if (!scope || !key) {
				statsLoading = false;
				return;
			}
			void (async () => {
				try {
					const result = await data.listSchedule(scope);
					if (!alive || result.eventId !== scope) return;
					if (data.kind === 'mock') {
						const preview = makePicklistPreview(result, roster);
						schedule = preview.schedule;
						series = preview.series;
					} else schedule = result;
					if (
						data.kind === 'api' &&
						scope.startsWith('2026') &&
						requested.length
					) {
						if (requested.length > 12)
							throw new Error(
								'Choose up to 12 unique Lovat metrics in the visible columns and weighted criteria.',
							);
						const numbers = key.split(',').map(Number),
							teams: Record<string, RobotSeries['teams'][string]> = {};
						for (let i = 0; i < numbers.length; i += 100) {
							const part = await readRobotSeries(
								scope,
								numbers.slice(i, i + 100),
								requested,
							);
							if (!alive) return;
							Object.assign(teams, part.teams);
						}
						series = {
							eventId: scope,
							metricIds: requested,
							verifiedOnly: false,
							teams,
						};
					}
				} catch (e) {
					if (alive)
						statsError =
							e instanceof Error ? e.message : 'Could not load metrics';
				} finally {
					if (alive) statsLoading = false;
				}
			})();
		});
		return () => {
			alive = false;
		};
	});
	$effect(() => {
		const ids = rosterKey;
		if (!ids || shared || !admin || pending) return;
		const next = mergeDraftOrder(doc.teams, ids.split(',').map(Number));
		if (next.join(',') !== doc.teams.join(',')) {
			untrack(() => {
				doc = { ...clone(doc), teams: next };
				saveDraft(partition, 'workspace-table', doc);
			});
		}
	});
	$effect(() => {
		if (
			session.data.kind !== 'mock' ||
			!rosterKey ||
			shared ||
			!ready ||
			pending
		)
			return;
		untrack(() => {
			if (loadDraft(partition, 'workspace-mock-seeded-v1', false)) return;
			const next = clone(doc);
			const column = next.noteColumns[0];
			if (column)
				for (const team of roster) {
					const key = team.number + ':' + column.id;
					if (!Object.hasOwn(next.notes, key))
						next.notes[key] = sampleNote(team.number);
				}
			if (
				!next.criteria.length &&
				['dcmp-first', 'dcmp-second', 'practice', 'sf-first'].includes(
					current.id,
				)
			)
				next.criteria = sampleCriteria.map((criterion) => ({ ...criterion }));
			doc = next;
			saveDraft(partition, 'workspace-table', next);
			saveDraft(partition, 'workspace-mock-seeded-v1', true);
		});
	});

	$effect(() => {
		const ordered = ranked,
			value = doc,
			published = shared;
		const computedScores = Object.fromEntries(
			Object.entries(scores).map(([n, v]) => [n, v ?? undefined]),
		);
		if (ready && rosterKey)
			untrack(() => onupdated(value, published, ordered, computedScores));
	});
	async function commit(
		next: Workspace,
		kind: Workspace['change'] = 'edit',
		forceShare = false,
	) {
		if (!mayEdit) return false;
		const publishing = forceShare || shared;
		const value = { ...clone(next), clientId, change: kind };
		if (value.columnOrder)
			value.columnOrder = value.columnOrder.filter(
				(id) =>
					id === 'pick-score' ||
					id === 'record' ||
					value.columns.includes(id) ||
					value.noteColumns.some((c) => c.id === id),
			);
		if (kind !== 'restore') delete value.restoreRevision;
		pending = true;
		error = '';
		generation++;
		try {
			if (publishing) {
				const record = await writeWorkspace(
					value,
					forceShare && !shared ? 'new' : revision,
				);
				if (!mounted) return false;
				setRecord(record);
			} else {
				if (kind !== 'lease') {
					localHistory = [...localHistory.slice(-19), clone(doc)];
					saveDraft(partition, 'workspace-history', localHistory);
				}
				doc = value;
				const failure = saveDraft(partition, 'workspace-table', doc);
				if (failure) error = failure;
			}
			return true;
		} catch (e) {
			error =
				e instanceof Error
					? e.message
					: 'Could not save. Your edit is not shared.';
			if (shared) {
				ready = false;
				refreshError = 'Reconnecting before another edit…';
			}
			return false;
		} finally {
			pending = false;
		}
	}
	function update(patch: Partial<Workspace>) {
		void commit({ ...clone(doc), ...patch });
	}
	async function reorder(team: number, target: number) {
		if (!reorderable || team === target) return;
		if (noteOpen && !(await closeNote(true))) return;
		if (!mayEdit) return;
		const shown = visible
			.map((row) => row.team.number)
			.filter((n) => ranked.includes(n));
		if (!shown.includes(team) || !shown.includes(target)) return;
		if (doc.pinned.includes(team) !== doc.pinned.includes(target)) {
			error =
				'Pinned teams stay above other teams. Unpin the team before moving it between groups.';
			return;
		}
		const base = sort
			? filterPicklistRows(rows, { sort, ascending, pinned: doc.pinned }).map(
					(row) => row.team.number,
				)
			: [...order];
		const moved = moveOrder(shown, team, target);
		const visibleSet = new Set(shown);
		let index = 0;
		const next = base.map((n) => (visibleSet.has(n) ? moved[index++] : n));
		const prior = {
			personal,
			personalOrder: [...personalOrder],
			teams: [...doc.teams],
			mode: doc.mode,
			sort,
			ascending,
			pinned: [...doc.pinned],
			removed: [...removed],
		};
		const persisted = mergeDraftOrder(next, fullOrder);
		if (personal) {
			personalOrder = next;
			saveDraft(partition, 'workspace-personal-order', next);
			sort = '';
		} else {
			if (!(await commit({ ...clone(doc), teams: persisted, mode: 'manual' })))
				return;
			sort = '';
		}
		movedToast(
			'Moved ' +
				team +
				' from row ' +
				(shown.indexOf(team) + 1) +
				' to ' +
				(shown.indexOf(target) + 1),
			async () => {
				if (
					!mounted ||
					!mayEdit ||
					personal !== prior.personal ||
					!same(doc.pinned, prior.pinned) ||
					!same(removed, prior.removed) ||
					sort !== ''
				)
					return undoUnavailable();
				if (prior.personal) {
					if (!same(personalOrder, next)) return undoUnavailable();
					personalOrder = prior.personalOrder;
					saveDraft(partition, 'workspace-personal-order', personalOrder);
				} else {
					if (!same(doc.teams, persisted) || doc.mode !== 'manual')
						return undoUnavailable();
					if (
						!(await commit({
							...clone(doc),
							teams: prior.teams,
							mode: prior.mode,
						}))
					)
						return;
				}
				sort = prior.sort;
				ascending = prior.ascending;
			},
		);
	}
	function startPointerDrag(event: PointerEvent, team: number) {
		if (!reorderable || event.button !== 0) return;
		event.preventDefault();
		event.stopPropagation();
		const geometry = dragGeometry('tr[data-team]', 'team', 'y', String(team));
		if (!geometry) return;
		cancelHold();
		pointerDrag = {
			geometry,
			id: event.pointerId,
			team,
			x: event.clientX,
			y: event.clientY,
			moved: false,
		};
		(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
	}
	function movePointerDrag(event: PointerEvent) {
		if (!pointerDrag || event.pointerId !== pointerDrag.id) return;
		if (
			!pointerDrag.moved &&
			Math.hypot(event.clientX - pointerDrag.x, event.clientY - pointerDrag.y) <
				4
		)
			return;
		pointerDrag.moved = true;
		dragging = pointerDrag.team;
		const scroll = workspaceElement?.querySelector('.table-wrap');
		if (scroll) {
			const bounds = scroll.getBoundingClientRect();
			if (event.clientY > bounds.bottom - 30) scroll.scrollTop += 16;
			else if (event.clientY < bounds.top + 30) scroll.scrollTop -= 16;
		}
		const g = pointerDrag.geometry;
		const motion = dragMotion(
			g,
			event.clientY -
				pointerDrag.y +
				(scroll?.scrollTop ?? g.scrollStart) -
				g.scrollStart,
			pointerDrag.y,
		);
		dragOver = Number(motion.target);
		rowMotion = motion.shifts;
	}
	function finishPointerDrag(event: PointerEvent, cancel = false) {
		if (!pointerDrag || event.pointerId !== pointerDrag.id) return;
		const from = pointerDrag.team,
			to = dragOver,
			moved = pointerDrag.moved;
		pointerDrag = null;
		dragging = null;
		dragOver = null;
		rowMotion = {};
		if (!cancel && moved && to !== null) void reorder(from, to);
	}

	function changeMode(mode: 'manual' | 'weighted') {
		if (mode !== doc.mode)
			update({ mode, teams: mergeDraftOrder(ranked, fullOrder) });
	}
	async function openRowMenu(
		event: MouseEvent | KeyboardEvent,
		number: number,
	) {
		if (
			event.target instanceof HTMLTextAreaElement ||
			event.target instanceof HTMLInputElement
		)
			return;
		event.preventDefault();
		const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
		const bounds = workspaceElement?.getBoundingClientRect();
		const x =
			('clientX' in event ? event.clientX : rect.left + 20) -
			(bounds?.left ?? 0);
		const y =
			('clientY' in event ? event.clientY : rect.bottom) - (bounds?.top ?? 0);
		rowMenu = {
			team: number,
			x: Math.max(8, Math.min(x, (bounds?.width ?? window.innerWidth) - 250)),
			y: Math.max(8, Math.min(y, (bounds?.height ?? window.innerHeight) - 354)),
		};
		await tick();
		rowMenuElement
			?.querySelector<HTMLElement>('button:not(:disabled)')
			?.focus();
	}
	function dismissRowMenu(event?: PointerEvent) {
		if (event && rowMenuElement?.contains(event.target as Node)) return;
		rowMenu = null;
	}
	function rowMenuKeys(event: KeyboardEvent) {
		if (!rowMenu) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			const n = rowMenu.team;
			rowMenu = null;
			document
				.querySelector<HTMLElement>('tr[data-team="' + n + '"] .team')
				?.focus();
			return;
		}
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			const buttons = [
				...(rowMenuElement?.querySelectorAll<HTMLButtonElement>(
					'button:not(:disabled)',
				) ?? []),
			];
			const index = buttons.findIndex((b) => b === document.activeElement);
			buttons[
				(index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) %
					buttons.length
			]?.focus();
		}
	}
	function rowAction(action: (number: number) => void) {
		const n = rowMenu?.team;
		rowMenu = null;
		if (n !== undefined) action(n);
	}
	function moveToEdge(number: number, top: boolean) {
		if (!mayEdit || noteOpen) return;
		const list = order.filter((n) => n !== number);
		const next = top ? [number, ...list] : [...list, number];
		if (personal) {
			personalOrder = next;
			saveDraft(partition, 'workspace-personal-order', next);
		} else update({ teams: mergeDraftOrder(next, fullOrder), mode: 'manual' });
		sort = '';
	}
	function sortBy(id: string, direction: boolean) {
		sort = id;
		ascending = direction;
	}
	function applySortOrder() {
		if (!mayEdit || noteOpen || !sort) return;
		const next = filterPicklistRows(rows, { sort, ascending }).map(
			(row) => row.team.number,
		);
		if (personal) {
			personalOrder = next;
			saveDraft(partition, 'workspace-personal-order', next);
		} else update({ teams: mergeDraftOrder(next, fullOrder), mode: 'manual' });
		sort = '';
	}

	async function removeTeam(number: number) {
		if (noteOpen && !(await closeNote(true))) return;
		if (
			!mayEdit ||
			noteOpen ||
			activeNotes.some(([key]) => key.startsWith(number + ':'))
		) {
			error = 'Finish active note edits before removing this team.';
			return;
		}
		if (
			!(await commit({
				...clone(doc),
				removedTeams: [...new Set([...removed, number])],
			}))
		)
			return;
		if (selected === number) selected = null;
		compare = compare.filter((n) => n !== number);
	}
	function restoreTeam(number: number) {
		update({ removedTeams: removed.filter((n) => n !== number) });
	}

	async function leaseNote(key: string) {
		if (!shared) return true;
		const lock = activeLease(doc, key);
		if (lock && lock.clientId !== clientId) {
			error = 'This cell is being edited by ' + lock.editor + '.';
			return false;
		}
		const leases = {
			...clone(doc.leases),
			[key]: {
				clientId,
				actor: lock?.actor ?? '',
				editor: lock?.editor ?? '',
				expiresAt: Date.now() + 120000,
			},
		};
		if (!(await commit({ ...clone(doc), leases }, 'lease'))) return false;
		return activeLease(doc, key)?.clientId === clientId;
	}
	async function focusNote() {
		await tick();
		noteInput?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		noteInput?.focus();
	}
	async function openNote(number: number, column: string) {
		if (isMinimized(column)) setMinimized(column, false);
		const key = number + ':' + column;
		if (noteOpen) {
			if (noteKey === key) {
				await focusNote();
				return;
			}
			// Moving to another cell saves the current draft, unless it conflicts.
			if (!(await closeNote(true))) return;
		}
		if (!mayEdit) return;
		if (!doc.teams.includes(number)) {
			if (!(await commit({ ...clone(doc), teams: [...fullOrder] }))) return;
		}
		if (!(await leaseNote(key))) return;
		noteKey = key;
		noteBase = doc.notes[key] ?? '';
		noteText = noteBase;
		noteOpen = true;
		// The inspector may refer to a team hidden by a search or filter.
		if (!visible.some((row) => row.team.number === number)) {
			query = '';
			filterTier = '';
			dnpMode = 'all';
		}
		await focusNote();
	}
	function resetNote() {
		noteOpen = false;
		noteKey = '';
		noteText = '';
		noteBase = '';
	}
	async function closeNote(save = false, replace = false): Promise<boolean> {
		if (!noteKey) {
			resetNote();
			return true;
		}
		if (pending) return false;
		if (save && noteText.length > 500) return false;
		// Capture the latest value explicitly acknowledged by the editor. The CAS
		// revision still guards against a concurrent write after this comparison.
		const expected = replace ? (doc.notes[noteKey] ?? '') : noteBase;
		if (save && noteDraftChanged(expected, doc.notes[noteKey], noteText)) {
			error =
				'This note changed while you were editing. Choose which version to keep.';
			await focusNote();
			return false;
		}
		if (
			shared &&
			(!ready || activeLease(doc, noteKey)?.clientId !== clientId)
		) {
			if (!save) {
				resetNote();
				return true;
			}
			if (!ready || !(await leaseNote(noteKey))) {
				error =
					'Your draft is still here. Reconnect and retry once the note is available.';
				return false;
			}
		}
		if (save && noteDraftChanged(expected, doc.notes[noteKey], noteText)) {
			error =
				'This note changed while you were editing. Choose which version to keep.';
			await focusNote();
			return false;
		}
		const next = clone(doc);
		delete next.leases[noteKey];
		if (save) {
			if (noteText.trim()) next.notes[noteKey] = noteText.trim();
			else delete next.notes[noteKey];
		}
		if ((!shared && !save) || (await commit(next, save ? 'edit' : 'lease'))) {
			resetNote();
			error = '';
			return true;
		}
		return false;
	}

	function editAssessment(n: number) {
		assessmentTeam = n;
		tier = doc.assessments[n]?.tier ?? '';
		dnp = doc.assessments[n]?.dnpReason ?? '';
	}
	async function saveAssessment() {
		if (assessmentTeam === null) return;
		const next = clone(doc.assessments);
		next[assessmentTeam] = { tier, dnpReason: dnp.trim().slice(0, 500) };
		if (await commit({ ...clone(doc), assessments: next }))
			assessmentTeam = null;
	}
	function changeSort(id: string) {
		if (sort === id && ascending === false) sort = '';
		else if (sort === id) ascending = false;
		else {
			sort = id;
			ascending = true;
		}
	}
	function togglePin(n: number) {
		update({
			pinned: doc.pinned.includes(n)
				? doc.pinned.filter((x) => x !== n)
				: [...doc.pinned, n],
		});
	}
	function toggleCompare(n: number) {
		compare = compare.includes(n)
			? compare.filter((x) => x !== n)
			: [...compare.slice(-3), n];
	}
	async function addNoteColumn() {
		const name = newColumn.trim().slice(0, 60);
		if (
			!name ||
			doc.noteColumns.length >= 8 ||
			doc.noteColumns.some(
				(c) => noteColumnLabel(c.name) === noteColumnLabel(name),
			)
		)
			return;
		if (
			await commit({
				...clone(doc),
				noteColumns: [...doc.noteColumns, { id: crypto.randomUUID(), name }],
			})
		) {
			newColumn = '';
			addNotesOpen = false;
		}
	}
	function removeColumn(id: string) {
		if (
			(noteOpen && noteKey.endsWith(':' + id)) ||
			activeNotes.some(([key]) => key.endsWith(':' + id))
		) {
			error = 'Save or cancel the note before removing its column.';
			return;
		}
		const next = clone(doc);
		next.noteColumns = next.noteColumns.filter((c) => c.id !== id);
		next.notes = Object.fromEntries(
			Object.entries(next.notes).filter(([k]) => !k.endsWith(':' + id)),
		);
		next.leases = Object.fromEntries(
			Object.entries(next.leases).filter(([k]) => !k.endsWith(':' + id)),
		);
		void commit(next);
	}
	function addCriterion() {
		if (
			!criterion ||
			doc.criteria.some((c) => c.metric === criterion) ||
			doc.criteria.length >= 12
		)
			return;
		update({ criteria: [...doc.criteria, { metric: criterion, weight: 0 }] });
		criterion = '';
	}
	function changeWeight(id: string, raw: string) {
		const value = Number(raw);
		if (Number.isFinite(value) && value >= -10 && value <= 10)
			update({
				criteria: doc.criteria.map((c) =>
					c.metric === id ? { ...c, weight: value } : c,
				),
			});
	}
	function saveLayout() {
		const name = layoutName.trim().slice(0, 60);
		if (!name) return;
		update({
			layouts: [
				...doc.layouts.filter((l) => l.name !== name).slice(-11),
				{ name, columns: [...doc.columns] },
			],
		});
		layoutName = '';
	}
	async function showHistory() {
		historyOpen = true;
		if (!shared) return;
		historyLoading = true;
		try {
			history = await workspaceHistory(doc.id);
		} catch (e) {
			error = String(e);
		} finally {
			historyLoading = false;
		}
	}
	async function restore(target: string) {
		try {
			const old = await workspaceRevision(doc.id, target);
			if (
				await commit(
					{
						...old,
						permissions: doc.permissions,
						leases: {},
						restoreRevision: target,
					},
					'restore',
				)
			)
				historyOpen = false;
		} catch (e) {
			error = String(e);
		}
	}
	function undoLocal() {
		if (!localHistory.length || !mayEdit) return;
		const old = localHistory[localHistory.length - 1];
		localHistory = localHistory.slice(0, -1);
		doc = { ...clone(old), leases: {}, clientId };
		saveDraft(partition, 'workspace-table', doc);
		saveDraft(partition, 'workspace-history', localHistory);
	}
	export function draftContext(): DraftTeamContext | null {
		if (!ready || revoked) return null;
		return Object.fromEntries(
			doc.teams.map((number) => {
				const row = rows.find((r) => r.team.number === number);
				const notes = doc.noteColumns.flatMap((c) => {
					const note = doc.notes[number + ':' + c.id]?.trim();
					return note ? [{ title: noteColumnLabel(c.name), text: note }] : [];
				});
				const metrics = tableColumns
					.filter((c) => c.kind === 'metric' && !isMinimized(c.id))
					.map((c) => ({
						title: c.heading
							? [
									c.heading.question ? c.heading.name : null,
									c.heading.question ?? c.heading.name,
									c.heading.statistic,
								]
									.filter(Boolean)
									.join(' · ')
							: c.label,
						value:
							formatCell(c.id, row?.cells[c.id]?.value) +
							(c.id === 'scout:reportCoverage' &&
							row?.cells[c.id]?.value != null
								? '%'
								: ''),
					}));
				return [number, { notes, metrics }];
			}),
		);
	}
	export function sharingState(): {
		permissions: PicklistPermissions;
		editable: boolean;
	} {
		return {
			permissions: clone(
				doc.permissions ??
					(shared
						? defaultPermissions()
						: { leads: 'none', members: 'none', users: [] }),
			),
			editable:
				ready &&
				(shared
					? canShare === true
					: admin && (current.source === 'local' || !current.source)),
		};
	}
	export async function sharePicklist(permissions: PicklistPermissions) {
		if (!sharingState().editable || !mayEdit) return false;
		if (noteOpen && !(await closeNote(true))) return false;
		return commit(
			{ ...clone(doc), permissions },
			'edit',
			session.data.kind === 'api' && !shared,
		);
	}
	export function refreshMetrics() {
		reload++;
		void refresh();
	}
	export async function renamePicklist(name: string) {
		const next = name.trim();
		if (!mayEdit || !next || next.length > 100) return false;
		if (next === doc.name) return true;
		return commit({ ...clone(doc), name: next });
	}
	export function exportCsv() {
		if (revoked || (shared && !ready)) return;
		const header = [
			'Team',
			'Name',
			'Pick rank',
			'Tier',
			'DNP reason',
			...(showEventRank ? ['Event rank'] : []),
			...tableColumns.map((c) => c.label),
		];
		const lines = rows.map((r) => {
			const n = r.team.number;
			return [
				n,
				r.team.name,
				rankMap.get(n),
				doc.assessments[n]?.tier ?? '',
				doc.assessments[n]?.dnpReason ?? '',
				...(showEventRank ? [r.cells.rank?.value ?? ''] : []),
				...tableColumns.map((c) =>
					c.kind === 'score'
						? (scores[n] ?? '')
						: c.kind === 'record'
							? (session.standings.find(
									(x) => x.eventId === eventId && x.team.number === n,
								)?.record ?? '')
							: c.kind === 'note'
								? (doc.notes[n + ':' + c.id] ?? '')
								: (r.cells[c.id]?.value ?? ''),
				),
			];
		});
		downloadText(
			doc.name + (session.data.kind === 'mock' ? '-sample.csv' : '.csv'),
			[header, ...lines].map((row) => row.map(csvCell).join(',')).join('\r\n'),
			'text/csv',
		);
	}
	async function importCsv() {
		try {
			const imported = parsePicklistTeamCsv(csvText, fullOrder);
			if (!imported.length) throw new Error('No team numbers in CSV.');
			if (
				await commit({
					...clone(doc),
					teams: mergeDraftOrder(imported, fullOrder),
					mode: 'manual',
				})
			) {
				importOpen = false;
				csvText = '';
			}
		} catch (e) {
			error = String(e);
		}
	}
</script>

<svelte:window
	onpointerdowncapture={placementPointerDown}
	onclickcapture={suppressPlacementClick}
	onpointerdown={(event) => {
		dismissRowMenu(event);
		dismissColumnMenu(event);
	}}
	onpointermove={(event) => {
		movePlacement(event);
		moveHold(event);
		movePointerDrag(event);
		moveColumnDrag(event);
	}}
	onpointerup={(event) => {
		releaseHold(event);
		finishPointerDrag(event);
		finishColumnDrag(event);
	}}
	onpointercancel={(event) => {
		releaseHold(event);
		finishPointerDrag(event, true);
		finishColumnDrag(event, true);
	}}
	onblur={() => {
		cancelHold();
		suppressedClick = null;
		rowMotion = {};
		pointerDrag = null;
		finishColumnDrag(undefined, true);
		dragging = null;
		dragOver = null;
	}}
	onkeydown={(event) => {
		if (placementKey(event)) return;
		rowMenuKeys(event);
		columnMenuKeys(event);
	}}
	onresize={() => {
		dismissRowMenu();
		dismissColumnMenu();
	}}
/>

<section
	class="workspace"
	class:drag-preview={!!columnDragging || dragging !== null}
	aria-label="Desktop picklist workspace"
	bind:this={workspaceElement}
>
	{#if placingColumn}
		{@const bounds = workspaceElement?.getBoundingClientRect()}
		<div
			class="column-placement-ghost"
			role="status"
			aria-label="Placing metric"
			style:left={Math.max(
				0,
				Math.min(
					placingColumn.x - (bounds?.left ?? 0) + 12,
					(bounds?.width ?? window.innerWidth) - 235,
				),
			) + 'px'}
			style:top={Math.max(
				0,
				Math.min(
					placingColumn.y - (bounds?.top ?? 0) + 12,
					(bounds?.height ?? window.innerHeight) -
						(placingColumn.question ? 100 : 80),
				),
			) + 'px'}
		>
			<strong>{placingColumn.name}</strong>{#if placingColumn.question}<small
					>{placingColumn.question}</small
				>{/if}{#if placingColumn.statistic}<small
					>{placingColumn.statistic}</small
				>{/if}
			<span>Click header to place · Esc to cancel</span>
		</div>
	{/if}
	<div class="toolbar">
		<div class="search">
			<SearchField
				label="Search teams"
				placeholder="Search teams"
				bind:value={query}
			/>
		</div>

		{#if sort}
			<button
				class="sort-chip"
				aria-label="Reset sort"
				onclick={() => (sort = '')}
			>
				{sort === 'rank'
					? 'Event rank'
					: sort === 'pick-score'
						? 'Pick score'
						: sort === 'team'
							? 'Team'
							: (columns.find((c) => c.id === sort)?.label ?? 'Sorted')}
				<Icon name="close" size={14} />
			</button>
		{/if}
		<span class="grow"></span>
		<span class="team-count"
			>{visible.length}{#if visible.length !== rows.length}
				/ {rows.length}{/if} teams</span
		>
		{#if personal}<span class="mode">Personal draft</span><Button
				variant="secondary"
				disabled={!mayEdit}
				onclick={async () => {
					if (
						await commit({
							...clone(doc),
							teams: mergeDraftOrder(order, fullOrder),
							mode: 'manual',
						})
					)
						personal = false;
				}}>Merge draft</Button
			>{/if}
		<span class="status" role="status"
			><span class:online={shared && ready} class="dot"></span>{shared
				? pending
					? 'Saving'
					: ready
						? 'Synced'
						: 'Reconnecting'
				: 'Local'}<span class="sep">·</span>{doc.mode === 'manual'
				? 'Manual'
				: 'Weighted'}</span
		>
		<Menu label="Picklist actions" bind:open={menuOpen}>
			{#snippet trigger(attrs)}<button
					{...attrs}
					class="tool"
					aria-label="More actions"
					title="More actions"><Icon name="more_horiz" size={24} /></button
				>{/snippet}
			{#if moveToastsMuted}<MenuItem
					label="Show move notifications"
					onclick={() => setMoveToastsMuted(false)}
				/>{/if}
			{#if mayEdit}
				<MenuItem
					label="Layouts & weights"
					disabled={!mayEdit}
					onclick={() => {
						menuOpen = false;
						columnsOpen = true;
					}}
				/>
				<MenuItem
					label={doc.mode === 'manual'
						? 'Switch to weighted order'
						: 'Switch to manual order'}
					disabled={!mayEdit}
					onclick={() => {
						menuOpen = false;
						changeMode(doc.mode === 'manual' ? 'weighted' : 'manual');
					}}
				/>
				<MenuItem
					label={personal ? 'Return to master' : 'Personal draft'}
					disabled={!mayEdit}
					onclick={() => {
						menuOpen = false;
						personal = !personal;
						if (personal && !personalOrder.length) {
							personalOrder = [...ranked];
							saveDraft(partition, 'workspace-personal-order', personalOrder);
						}
					}}
				/>
				<MenuItem
					label="Duplicate workspace"
					disabled={!mayEdit}
					onclick={() => {
						menuOpen = false;
						onduplicate(clone(doc), ranked);
					}}
				/>
				<MenuItem
					label="Import CSV"
					disabled={!mayEdit}
					onclick={() => {
						menuOpen = false;
						importOpen = true;
					}}
				/>
				<MenuSeparator />
			{/if}
			{#if sort}<MenuItem
					label="Use sorted order"
					disabled={!mayEdit || noteOpen}
					onclick={() => {
						menuOpen = false;
						applySortOrder();
					}}
				/>{/if}
			{#if removed.length}<MenuItem
					label={'Restore removed teams (' + removed.length + ')'}
					disabled={!mayEdit}
					onclick={() => {
						menuOpen = false;
						restoreOpen = true;
					}}
				/>{/if}
			<MenuItem
				label="History"
				onclick={() => {
					menuOpen = false;
					void showHistory();
				}}
			/>
			<MenuItem
				label="Print"
				onclick={() => {
					menuOpen = false;
					window.print();
				}}
			/>
		</Menu>
	</div>
	{#if activeNotes.length}<small class="presence"
			>{activeNotes
				.map(([key, l]) => l.editor + ' editing Team ' + key.split(':')[0])
				.join(' · ')}</small
		>{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	{#if refreshError}<p class="error" role="alert">
			{refreshError}{#if !revoked}
				Your last confirmed list remains visible.{/if}
		</p>{/if}
	{#if statsError}<p class="error">{statsError}</p>{/if}
	{#if statsLoading}<small role="status">Loading authorized metrics…</small
		>{/if}
	<div
		class="split"
		class:inspecting={selected !== null || compared.length > 1}
	>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard-accessible horizontal and vertical scroll.) -->
		<div
			class="table-wrap"
			use:fitNoteColumns
			role="region"
			aria-label="Picklist table scroll area"
			tabindex="0"
		>
			<table
				aria-label="Tournament picklist"
				class:heatmapped={performancePalette !== 'off'}
			>
				<thead
					class:three-line-header={tableColumns.some(
						(c) => !!c.heading?.question && !isMinimized(c.id),
					)}
					class:two-line-header={tableColumns.some(
						(c) => !!c.heading?.statistic && !isMinimized(c.id),
					)}
					><tr>
						<th scope="col" class="rank-col">Pick</th>
						<th
							scope="col"
							class="team-col"
							aria-label="Team"
							aria-sort={sort === 'team'
								? ascending
									? 'ascending'
									: 'descending'
								: 'none'}
							><button onclick={() => changeSort('team')}
								>Team {#if sort === 'team'}<Icon
										name={ascending ? 'arrow_up' : 'arrow_down'}
										size={14}
									/>{/if}</button
							><span
								class="team-add-column"
								class:append-target={placingColumn?.index ===
									tableColumns.length}
								><Menu label="Add column" bind:open={addColumnOpen}>
									{#snippet trigger(attrs)}
										<button
											{...attrs}
											class="add-column-button"
											aria-label="Add column"
											title="Add column"
											disabled={!mayEdit}><Icon name="add" size={24} /></button
										>
									{/snippet}
									{#key addMetricGroup?.id ?? addFormId ?? addCategory}<div
											class="metric-menu-level"
										>
											{#if addCategory === 'root'}
												<MenuItem
													label="Lovat"
													onclick={(event) => selectAddCategory(event, 'lovat')}
												>
													{#snippet icon()}<img
															class="provider-logo lovat-provider-logo"
															src="/favicon.png"
															alt=""
															width="18"
															height="18"
														/>{/snippet}
												</MenuItem>
												<MenuItem
													label="TBA"
													onclick={(event) => selectAddCategory(event, 'tba')}
												>
													{#snippet icon()}<img
															class="provider-logo"
															src="/sources/tba.png"
															alt=""
															width="18"
															height="18"
														/>{/snippet}
												</MenuItem>
												<MenuItem
													label="Lovat forms"
													onclick={(event) => selectAddCategory(event, 'forms')}
													>{#snippet icon()}<Icon
															name="assignment"
															size={18}
														/>{/snippet}</MenuItem
												>
												<MenuItem
													label="Notes"
													disabled={!mayEdit || doc.noteColumns.length >= 8}
													onclick={openAddNote}
												>
													{#snippet icon()}<Icon
															name="edit"
															size={18}
														/>{/snippet}
												</MenuItem>
											{:else}
												{#if !addMetricGroup && addCategory === 'forms' && addFormId}<MenuItem
														label={selectedForm?.label ?? 'Form'}
														onclick={backToForms}
														>{#snippet icon()}<Icon
																name="arrow_back"
																size={18}
															/>{/snippet}</MenuItem
													><MenuSeparator />
												{:else if !addMetricGroup}<MenuItem
														label={addCategory === 'lovat'
															? 'Lovat'
															: addCategory === 'forms'
																? 'Lovat forms'
																: 'TBA'}
														onclick={(event) =>
															selectAddCategory(event, 'root')}
													>
														{#snippet icon()}<Icon
																name="arrow_back"
																size={18}
															/>{/snippet}
													</MenuItem>
													<MenuSeparator />{/if}
												{#if !addMetricGroup && addCategory === 'lovat' && !tableColumns.some((c) => c.id === 'pick-score')}
													<MenuItem
														label="Pick score"
														onclick={(event) =>
															beginColumnPlacement('pick-score', event)}
														>{#snippet icon()}<Icon
																name="add"
																size={18}
															/>{/snippet}</MenuItem
													>
												{:else if !addMetricGroup && addCategory === 'tba' && !tableColumns.some((c) => c.id === 'record')}
													<MenuItem
														label="Record"
														onclick={(event) =>
															beginColumnPlacement('record', event)}
														>{#snippet icon()}<Icon
																name="add"
																size={18}
															/>{/snippet}</MenuItem
													>
												{/if}

												{#if addCategory === 'forms' && !addFormId}
													{#each availableForms as form (form.id)}
														<MenuItem
															label={form.label}
															disabled={doc.columns.length >= 14}
															onclick={(event) => selectForm(event, form.id)}
															>{#snippet icon()}<Icon
																	name="assignment"
																	size={18}
																/>{/snippet}</MenuItem
														>
													{:else}
														<MenuItem
															label={formMetricsLoading
																? 'Loading form ratings…'
																: formMetricsError
																	? 'Could not load form ratings'
																	: formMetrics.forms.length
																		? 'All form ratings added'
																		: 'No event-scoped rating responses'}
															disabled
														/>
														{#if formMetricsError}<MenuItem
																label="Try again"
																onclick={(event) => {
																	event.preventDefault();
																	reload++;
																}}
															/>{/if}
													{/each}
												{:else if addMetricGroup}
													<MenuItem
														label={addMetricGroup.label}
														onclick={backToMetrics}
														>{#snippet icon()}<Icon
																name="arrow_back"
																size={18}
															/>{/snippet}</MenuItem
													>
													<MenuSeparator />
													{#each addMetricGroup.options as option (option.id)}
														<MenuItem
															label={option.label}
															disabled={doc.columns.includes(option.id) ||
																doc.columns.length >= 14}
															onclick={(event) =>
																beginColumnPlacement(option.id, event)}
															>{#snippet icon()}<Icon
																	name={statisticIcon(option.label)}
																	size={18}
																/>{/snippet}</MenuItem
														>
													{/each}
												{:else}
													{#each availableGroups as group (group.id)}
														<MenuItem
															label={group.label}
															disabled={doc.columns.length >= 14}
															onclick={(event) =>
																selectMetricGroup(event, group)}
															>{#snippet icon()}<Icon
																	name={groupIcon(group)}
																	size={18}
																/>{/snippet}</MenuItem
														>
													{:else}
														<MenuItem
															label={addCategory === 'forms'
																? formMetricsLoading
																	? 'Loading form ratings…'
																	: formMetricsError
																		? 'Could not load form ratings'
																		: formMetrics.forms.length
																			? 'All form ratings added'
																			: 'No event-scoped rating responses'
																: 'All metrics added'}
															disabled
														/>
														{#if addCategory === 'forms' && formMetricsError}<MenuItem
																label="Try again"
																onclick={(event) => {
																	event.preventDefault();
																	reload++;
																}}
															/>{/if}
													{/each}
												{/if}
												{#if addCategory === 'tba'}
													<MenuSeparator />
													<a
														class="source-attribution"
														href="https://www.thebluealliance.com/"
														target="_blank"
														rel="noopener noreferrer"
														>Powered by The Blue Alliance</a
													>
												{/if}
											{/if}
										</div>{/key}</Menu
								></span
							></th
						>
						{#each tableColumns as c (c.id)}
							<th
								scope="col"
								aria-label={c.heading
									? [c.heading.name, c.heading.question, c.heading.statistic]
											.filter(Boolean)
											.join(' · ')
									: c.label}
								data-column={c.id}
								class:numeric={c.kind !== 'note'}
								class:form-column={!!c.heading?.question}
								class:minimized-column={isMinimized(c.id)}
								class:note-col={c.kind === 'note'}
								class:score-column={c.kind === 'score'}
								class:record-column={c.kind === 'record'}
								class:column-dragging={columnDragging === c.id}
								class:placing-after={placingColumn?.index ===
									tableColumns.length && tableColumns.at(-1)?.id === c.id}
								class:placing-before={placingColumn?.index != null &&
									tableColumns[placingColumn.index]?.id === c.id}
								aria-sort={c.kind === 'note' || c.kind === 'record'
									? undefined
									: sort === c.id
										? ascending
											? 'ascending'
											: 'descending'
										: 'none'}
								style:transform={columnMotion[c.id]
									? 'translateX(' + columnMotion[c.id] + 'px)'
									: undefined}
								onpointerdown={(event) => startColumnDrag(event, c.id)}
								onclickcapture={suppressHeldClick}
								oncontextmenu={(event) => openColumnMenu(event, c.id)}
								onkeydown={(event) => {
									if (event.key === 'F10' && event.shiftKey)
										void openColumnMenu(event, c.id);
								}}
							>
								<div class="column-header">
									{#if isMinimized(c.id)}
										<button
											class="column-title minimized-button"
											aria-label={'Expand ' + c.label}
											title={'Expand ' + c.label}
											onclick={() => toggleMinimized(c.id)}
											><Icon name="chevron_right" size={18} /></button
										>
									{:else if c.kind === 'note' || c.kind === 'record'}<button
											class="column-title static-column-title"
											><span class="column-title-main">{c.label}</span></button
										>{:else}
										<button
											class="column-title"
											title={c.label}
											onclick={() => changeSort(c.id)}
											>{#if c.heading?.question}<span class="column-form-name"
													>{c.heading.name}</span
												>{/if}<span class="column-title-main"
												>{c.heading?.question ??
													c.heading?.name ??
													c.label}{#if sort === c.id}<span
														class="column-sort-icon"
														><Icon
															name={ascending ? 'arrow_up' : 'arrow_down'}
															size={14}
														/></span
													>{/if}</span
											>{#if c.heading?.statistic}<span class="column-statistic"
													>{c.heading.statistic}</span
												>{/if}</button
										>
									{/if}
								</div>
							</th>
						{/each}
					</tr></thead
				>
				<tbody
					>{#each visible as row (row.team.number)}
						{@const n = row.team.number}
						<tr
							data-team={n}
							class:chosen={selected === n}
							class:excluded={!!doc.assessments[n]?.dnpReason}
							class:dragging-row={dragging === n}
							style:transform={rowMotion[n]
								? 'translateY(' + rowMotion[n] + 'px)'
								: undefined}
							onpointerdown={startHold}
							onclickcapture={suppressHeldClick}
							oncontextmenu={(event) => openRowMenu(event, n)}
						>
							<td
								class="rank-col"
								style:--rank-tint={color('pick-rank', rankMap.get(n))}
								><span class="rank-number">{rankMap.get(n)}</span
								>{#if reorderable}<button
										class="row-grip"
										aria-label={'Drag team ' + n + ' to reorder'}
										title="Drag to reorder"
										onpointerdown={(event) => startPointerDrag(event, n)}
										><Icon name="drag_indicator" size={16} /></button
									>{/if}</td
							>
							<td class="team-col"
								><button
									class="team"
									aria-pressed={selected === n}
									title={row.team.name + ' · Right-click for actions'}
									onclick={() => (selected = n)}
									onkeydown={(e) => {
										if (
											e.key === 'ContextMenu' ||
											(e.shiftKey && e.key === 'F10')
										) {
											void openRowMenu(e, n);
											return;
										}
										if (e.altKey && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
											e.preventDefault();
											const i = order.indexOf(n);
											const to = order[i + (e.key === 'ArrowUp' ? -1 : 1)];
											if (to !== undefined) reorder(n, to);
										}
									}}
								>
									<TeamLogo
										number={n}
										src={row.team.branding.logo}
										color={row.team.branding.color ?? 'transparent'}
										size={36}
										imageSize={32}
									/><span class="team-identity"
										><span class="team-number-line"
											><strong>{row.team.displayNumber || n}</strong
											>{#if showEventRank && row.cells.rank?.value != null}<span
													class="event-rank"
													title={'Event rank ' + row.cells.rank.value}
													>#{row.cells.rank.value}</span
												>{/if}</span
										><small>{row.team.name}</small></span
									>
									{#if doc.pinned.includes(n)}<Icon
											name="star"
											size={16}
											fill
										/>{/if}{#if doc.assessments[n]?.tier}<span class="tier"
											>{doc.assessments[n].tier}</span
										>{/if}{#if doc.assessments[n]?.dnpReason}<span class="dnp"
											>DNP</span
										>{/if}{#if compare.includes(n)}<Icon
											name="check_circle"
											size={16}
										/>{/if}
								</button></td
							>
							{#each tableColumns as c (c.id)}
								{#if isMinimized(c.id)}
									<td
										class="minimized-column minimized-cell"
										data-column={c.id}
										aria-label={c.label + ' minimized'}
										class:column-dragging={columnDragging === c.id}
										style:transform={columnMotion[c.id]
											? 'translateX(' + columnMotion[c.id] + 'px)'
											: undefined}
									></td>
								{:else if c.kind === 'score'}
									<td
										class="numeric score score-column"
										style:background-color={color('pick-score', scores[n])}
										data-column={c.id}
										class:column-dragging={columnDragging === c.id}
										style:transform={columnMotion[c.id]
											? 'translateX(' + columnMotion[c.id] + 'px)'
											: undefined}
										><button
											class="metric-cell"
											aria-label={'Details for ' + n + ' · Pick score'}
											aria-expanded={metricDetail?.team === n &&
												metricDetail.column === 'pick-score'}
											onclick={() => toggleMetric(n, 'pick-score')}
											>{scores[n] == null ? '—' : scores[n]!.toFixed(1)}<span
												class="metric-chevron"
												><Icon
													name={metricDetail?.team === n &&
													metricDetail.column === 'pick-score'
														? 'keyboard_arrow_up'
														: 'keyboard_arrow_down'}
													size={14}
												/></span
											></button
										></td
									>
								{:else if c.kind === 'record'}
									<td
										class="numeric record-column"
										style:background-color={color(
											'record',
											valueForColor('record', row),
										)}
										data-column={c.id}
										class:column-dragging={columnDragging === c.id}
										style:transform={columnMotion[c.id]
											? 'translateX(' + columnMotion[c.id] + 'px)'
											: undefined}
										>{session.standings.find(
											(x) => x.eventId === eventId && x.team.number === n,
										)?.record ?? '—'}</td
									>
								{:else if c.kind === 'metric'}
									{@const v = row.cells[c.id]}
									<td
										class="numeric"
										class:missing={v?.value == null}
										data-column={c.id}
										class:column-dragging={columnDragging === c.id}
										style:transform={columnMotion[c.id]
											? 'translateX(' + columnMotion[c.id] + 'px)'
											: undefined}
										style:background-color={color(c.id, v?.value)}
									>
										<button
											class="metric-cell"
											aria-label={'Details for ' +
												n +
												' · ' +
												(c.metric?.label ?? c.label)}
											aria-expanded={metricDetail?.team === n &&
												metricDetail.column === c.id}
											onclick={() => toggleMetric(n, c.id)}
											title={'View ' +
												(c.metric?.label ?? c.label) +
												' details'}
											>{formatCell(
												c.id,
												v?.value,
											)}{#if c.id === 'scout:reportCoverage' && v?.value != null}%{/if}<span
												class="metric-chevron"
												><Icon
													name={metricDetail?.team === n &&
													metricDetail.column === c.id
														? 'keyboard_arrow_up'
														: 'keyboard_arrow_down'}
													size={14}
												/></span
											></button
										>
									</td>
								{:else}
									{@const k = n + ':' + c.id}
									{@const l = activeLease(doc, k, leaseNow)}
									<td
										class="note"
										data-column={c.id}
										class:column-dragging={columnDragging === c.id}
										style:transform={columnMotion[c.id]
											? 'translateX(' + columnMotion[c.id] + 'px)'
											: undefined}
										class:editing-note={noteOpen && noteKey === k}
									>
										{#if noteOpen && noteKey === k}
											<div class="inline-note">
												<textarea
													bind:this={noteInput}
													bind:value={noteText}
													use:resizeNote
													spellcheck={false}
													maxlength={500}
													rows="2"
													aria-label={'Note for ' + n + ' · ' + c.label}
													placeholder="Add note"
													disabled={pending}
													onkeydown={(event) => {
														if (event.isComposing) return;
														if (event.key === 'Escape') {
															event.preventDefault();
															void closeNote(false);
														}
														if (event.key === 'Enter' && !event.shiftKey) {
															event.preventDefault();
															void closeNote(true);
														}
													}}
												></textarea>
												{#if noteConflict}
													<div class="note-conflict" role="alert">
														<strong>Newer note</strong>
														<span>{doc.notes[k] || '(empty)'}</span>
														<button
															disabled={pending}
															onclick={() => closeNote(false)}
															>Keep newer</button
														>
														<button
															disabled={pending || !ready}
															onclick={() => closeNote(true, true)}
															>Replace with mine</button
														>
													</div>
												{:else}
													<div class="inline-note-actions">
														<button
															type="button"
															title="Cancel (Esc)"
															aria-label="Cancel note"
															disabled={pending}
															onclick={() => closeNote(false)}
															><Icon name="close" size={18} /></button
														>
														<button
															type="button"
															title="Save (Enter)"
															aria-label="Save note"
															disabled={pending || !ready}
															onclick={() => closeNote(true)}
															><Icon name="check" size={18} /></button
														>
													</div>
												{/if}
											</div>
										{:else}
											<PicklistNotePreview
												text={l && l.clientId !== clientId
													? 'Editing · ' + l.editor
													: doc.notes[k] || ''}
												note={doc.notes[k] || ''}
												label={n + ' · ' + c.label}
												disabled={!mayEdit || !!(l && l.clientId !== clientId)}
												editingBy={l?.editor}
												onedit={() => openNote(n, c.id)}
											/>
										{/if}
									</td>
								{/if}
							{/each}
						</tr>

						{#if metricDetail?.team === n}
							{@const column = columns.find(
								(c) => c.id === metricDetail?.column,
							)}
							{#if metricDetail.column === 'pick-score'}
								<tr class="metric-detail-row"
									><td colspan={2 + tableColumns.length}
										><PicklistScoreDetails
											{row}
											cohort={dataRows}
											criteria={scoreCriteria}
											score={scores[n]}
											onclose={() => (metricDetail = null)}
										/></td
									></tr
								>
							{:else if column}
								<tr class="metric-detail-row"
									><td colspan={2 + tableColumns.length}
										><PicklistMetricDetails
											{row}
											{column}
											formSamples={formMetricSamples(
												formMetrics.columns[column.id],
												n,
											)}
											recent={Number(recent)}
											sample={session.data.kind === 'mock'}
											onclose={() => (metricDetail = null)}
										/></td
									></tr
								>
							{/if}
						{/if}
					{:else}<tr
							><td colspan={2 + tableColumns.length}
								>No teams match these filters.</td
							></tr
						>{/each}</tbody
				>
			</table>
		</div>
		{#if selected !== null || compared.length > 1}
			<div class="details">
				{#if compared.length > 1}
					<aside class="compare" aria-label="Compare selected teams">
						<h3>Comparison</h3>
						<table>
							<thead
								><tr
									><th scope="col">Metric</th
									>{#each compared as r (r.team.number)}<th scope="col"
											>{r.team.number}</th
										>{/each}</tr
								></thead
							><tbody
								>{#each columns as c (c.id)}<tr
										><td>{c.label}</td>{#each compared as r (r.team.number)}<td
												>{formatCell(c.id, r.cells[c.id]?.value)}</td
											>{/each}</tr
									>{/each}</tbody
							>
						</table>
						<Button variant="secondary" onclick={() => (compare = [])}
							>Clear comparison</Button
						>
					</aside>
				{:else}
					<PicklistTeamInspector
						row={selectedRow}
						fields={columns}
						onteam={(n) => {
							session.teamLookup.connectedSection = 'Overview';
							onaction({ type: 'lookup.team', team: n });
						}}
						onpit={(n) => {
							session.teamLookup.connectedSection = 'Data';
							onaction({ type: 'lookup.team', team: n });
						}}
						onreports={(n) =>
							onaction({
								type: 'navigation.open',
								route: 'scouting.matches.team',
								params: { team: String(n) },
							})}
						onclose={() => (selected = null)}
					>
						{#snippet actions()}{#if selected !== null}
								<div class="team-tools" aria-label="Selected team actions">
									<button
										class="tool"
										aria-label={'Pin ' + selected}
										title="Pin team"
										aria-pressed={doc.pinned.includes(selected)}
										disabled={!mayEdit}
										onclick={() => togglePin(selected!)}
										><Icon
											name="star"
											fill={doc.pinned.includes(selected)}
											size={24}
										/></button
									>
									<button
										class="tool"
										aria-label={'Compare ' + selected}
										title="Compare team"
										aria-pressed={compare.includes(selected)}
										onclick={() => toggleCompare(selected!)}
										><Icon
											name={compare.includes(selected)
												? 'check_circle'
												: 'compare_arrows'}
											size={24}
										/></button
									>
									<button
										class="tool"
										aria-label={'Edit tier and DNP for ' + selected}
										title="Edit assessment"
										disabled={!mayEdit}
										onclick={() => editAssessment(selected!)}
										><Icon
											name="flag"
											fill={!!doc.assessments[selected]?.dnpReason}
											size={24}
										/></button
									>
									<span class="grow"></span>
									<IconButton
										variant="tertiary"
										label={'Move ' + selected + ' up'}
										disabled={!reorderable || order.indexOf(selected) === 0}
										onclick={() =>
											reorder(selected!, order[order.indexOf(selected!) - 1])}
										>{#snippet icon()}<Icon
												name="keyboard_arrow_up"
												size={24}
											/>{/snippet}</IconButton
									>
									<IconButton
										variant="tertiary"
										label={'Move ' + selected + ' down'}
										disabled={!reorderable ||
											order.indexOf(selected) === order.length - 1}
										onclick={() =>
											reorder(selected!, order[order.indexOf(selected!) + 1])}
										>{#snippet icon()}<Icon
												name="keyboard_arrow_down"
												size={24}
											/>{/snippet}</IconButton
									>
								</div>
							{/if}{/snippet}
						{#snippet notes()}
							{#if selected !== null}
								{#if doc.assessments[selected]?.dnpReason}
									<div class="assessment-reason">
										<Icon name="flag" size={16} fill />{doc.assessments[
											selected
										].dnpReason}
									</div>
								{/if}
								<section class="notes-detail" aria-label="Picklist notes">
									<h3>Picklist notes</h3>
									{#each doc.noteColumns as c (c.id)}
										{@const key = selected + ':' + c.id}
										{@const lease = activeLease(doc, key, leaseNow)}
										<button
											class="note-detail-button"
											disabled={!mayEdit ||
												!!(lease && lease.clientId !== clientId)}
											aria-label={'Edit ' + noteColumnLabel(c.name)}
											onclick={() => openNote(selected!, c.id)}
										>
											<span
												><strong>{noteColumnLabel(c.name)}</strong><span
													class="note-detail-text"
													>{lease && lease.clientId !== clientId
														? 'Editing · ' + lease.editor
														: doc.notes[key] || 'Add note'}</span
												></span
											>
											<Icon name="edit" size={18} />
										</button>
									{/each}
								</section>
							{/if}
						{/snippet}
					</PicklistTeamInspector>
				{/if}
			</div>
		{/if}
	</div>
	{#if session.data.kind !== 'mock' || compare.length === 1}<small
			class="footer-info"
			>{#if session.data.kind !== 'mock'}TBA and Lovat data{/if}
			{#if compare.length === 1}<button onclick={() => (compare = [])}
					>1 selected for comparison <Icon name="close" size={14} /></button
				>{/if}</small
		>{/if}

	{#if columnMenu}
		{@const c = tableColumns.find((c) => c.id === columnMenu?.id)}
		{#if c}<div
				class="row-menu"
				role="menu"
				aria-label={c.label + ' column menu'}
				bind:this={columnMenuElement}
				style:left={columnMenu.x + 'px'}
				style:top={columnMenu.y + 'px'}
			>
				<span class="menu-title">{c.label}</span>
				{#if c.kind === 'metric' || c.kind === 'score'}
					<button
						role="menuitem"
						onclick={() => columnAction((id) => sortBy(id, true))}
						><Icon name="arrow_up" size={18} />Sort ascending</button
					>
					<button
						role="menuitem"
						onclick={() => columnAction((id) => sortBy(id, false))}
						><Icon name="arrow_down" size={18} />Sort descending</button
					>
					<hr />
				{/if}
				<button
					role="menuitem"
					disabled={!mayEdit || tableColumns[0]?.id === c.id}
					onclick={() => columnAction((id) => shiftTableColumn(id, -1))}
					><Icon name="arrow_back" size={18} />Move left</button
				>
				<button
					role="menuitem"
					disabled={!mayEdit || tableColumns.at(-1)?.id === c.id}
					onclick={() => columnAction((id) => shiftTableColumn(id, 1))}
					><Icon name="arrow_forward" size={18} />Move right</button
				>
				<hr />
				<button role="menuitem" onclick={() => columnAction(toggleMinimized)}
					><Icon
						name={isMinimized(c.id) ? 'chevron_right' : 'chevron_left'}
						size={18}
					/>{isMinimized(c.id) ? 'Expand column' : 'Minimize column'}</button
				>
				<button
					role="menuitem"
					class="remove-team"
					disabled={!mayEdit}
					onclick={() => columnAction(removeTableColumn)}
					><Icon name="delete" size={18} />Remove column</button
				>
			</div>{/if}
	{/if}
	{#if rowMenu}
		<div
			class="row-menu"
			role="menu"
			aria-label={'Team ' + rowMenu.team + ' actions'}
			bind:this={rowMenuElement}
			style:left={rowMenu.x + 'px'}
			style:top={rowMenu.y + 'px'}
		>
			<span class="menu-title">Team {rowMenu.team}</span>
			<button
				role="menuitem"
				disabled={!mayEdit || noteOpen}
				onclick={() => rowAction((n) => moveToEdge(n, true))}
				><Icon name="arrow_up" size={18} />Move to top</button
			>
			<button
				role="menuitem"
				disabled={!mayEdit || noteOpen}
				onclick={() => rowAction((n) => moveToEdge(n, false))}
				><Icon name="arrow_down" size={18} />Move to bottom</button
			>
			<button
				role="menuitem"
				disabled={!mayEdit}
				onclick={() => rowAction(togglePin)}
				><Icon name="star" size={18} />{doc.pinned.includes(rowMenu.team)
					? 'Unpin team'
					: 'Pin team'}</button
			>
			{#if doc.noteColumns[0]}<button
					role="menuitem"
					disabled={!mayEdit}
					onclick={() =>
						rowAction((n) => void openNote(n, doc.noteColumns[0].id))}
					><Icon name="edit" size={18} />Edit notes</button
				>{/if}
			<hr />
			<button
				role="menuitem"
				onclick={() => rowAction(() => sortBy('rank', true))}
				><Icon name="list-ordered" size={18} />Sort by event rank</button
			>
			<button
				role="menuitem"
				onclick={() => rowAction(() => sortBy('pick-score', false))}
				><Icon name="arrow_down" size={18} />Sort by pick score</button
			>
			<hr />
			<button
				role="menuitem"
				class="remove-team"
				disabled={!mayEdit}
				onclick={() => rowAction((n) => void removeTeam(n))}
				><Icon name="delete" size={18} />Remove from picklist</button
			>
		</div>
	{/if}
</section>
<Dialog bind:open={restoreOpen} title="Removed teams">
	<div class="config">
		{#each removed as n}
			<div class="config-row">
				<span
					>{n} · {roster.find((team) => team.number === n)?.name ??
						'Team'}</span
				><Button
					variant="secondary"
					disabled={!mayEdit}
					onclick={() => restoreTeam(n)}>Restore</Button
				>
			</div>
		{:else}<p>All teams are on this picklist.</p>{/each}
	</div>
	{#snippet actions()}<Button
			variant="secondary"
			onclick={() => (restoreOpen = false)}>Done</Button
		><Button
			disabled={!mayEdit || !removed.length}
			onclick={() => update({ removedTeams: [] })}>Restore all</Button
		>{/snippet}
</Dialog>

<Dialog bind:open={noteRemoveOpen} title="Remove note column">
	<p>
		Remove {noteRemovalLabel} and its {noteRemovalCount} saved notes? You can restore
		a previous revision from History.
	</p>
	{#snippet actions()}
		<Button variant="secondary" onclick={() => (noteRemoveOpen = false)}
			>Cancel</Button
		>
		<Button
			disabled={!mayEdit}
			onclick={() => {
				removeColumn(pendingNoteRemoval);
				noteRemoveOpen = false;
			}}>Remove column</Button
		>
	{/snippet}
</Dialog>

<Dialog bind:open={addNotesOpen} title="Add notes column">
	<TextField label="Note column name" bind:value={newColumn} />
	{#snippet actions()}
		<Button variant="secondary" onclick={() => (addNotesOpen = false)}
			>Cancel</Button
		>
		<Button disabled={!mayEdit || !possibleNoteName} onclick={addNoteColumn}
			>Add note column</Button
		>
	{/snippet}
</Dialog>
<Dialog bind:open={columnsOpen} title="Layouts and weights">
	<div class="config">
		<h3>Saved layouts</h3>
		<TextField label="Layout name" bind:value={layoutName} /><Button
			disabled={!mayEdit || !layoutName.trim()}
			onclick={saveLayout}>Save layout</Button
		>
		{#each doc.layouts as l (l.name)}<div class="config-row">
				<span>{l.name}</span><button
					disabled={!mayEdit}
					onclick={() =>
						update({
							columns: normalizePicklistColumns(l.columns),
							columnOrder: undefined,
						})}>Apply</button
				><button
					disabled={!mayEdit}
					onclick={() =>
						update({ layouts: doc.layouts.filter((x) => x.name !== l.name) })}
					>Remove</button
				>
			</div>{/each}
		<Button
			variant="secondary"
			disabled={!mayEdit}
			onclick={() =>
				update({
					columns: [...defaultPicklistColumns],
					columnOrder: undefined,
				})}>Reset layout</Button
		>
		<h3>Weighted formula</h3>
		<small
			>Positive weights prefer higher values; negative weights prefer lower.
			Missing observations have no score.</small
		>
		<Select
			label="Criterion"
			items={[
				{ value: '', label: 'Choose metric' },
				...picklistMetricColumns
					.filter((c) => !doc.criteria.some((w) => w.metric === c.id))
					.map((c) => ({ value: c.id, label: c.label })),
			]}
			bind:value={criterion}
		/>
		<Button
			disabled={!mayEdit || !criterion || doc.criteria.length >= 12}
			onclick={addCriterion}>Add criterion</Button
		>
		{#each doc.criteria as c (c.metric)}<div class="config-row">
				<span
					>{picklistMetricColumns.find((x) => x.id === c.metric)?.label ??
						c.metric}</span
				><input
					type="number"
					min="-10"
					max="10"
					step="1"
					aria-label="Criterion weight"
					value={c.weight}
					disabled={!mayEdit}
					onchange={(e) => changeWeight(c.metric, e.currentTarget.value)}
				/><button
					disabled={!mayEdit}
					onclick={() =>
						update({
							criteria: doc.criteria.filter((x) => x.metric !== c.metric),
						})}>Remove</button
				>
			</div>{/each}
	</div>
	{#snippet actions()}<Button
			variant="secondary"
			onclick={() => (columnsOpen = false)}>Done</Button
		>{/snippet}
</Dialog>
<Dialog
	open={assessmentTeam !== null}
	title={'Team ' + assessmentTeam + ' assessment'}
	onclose={() => (assessmentTeam = null)}
>
	<Select
		label="Tier"
		items={tiers.map((t) => ({ value: t, label: t || 'No tier' }))}
		bind:value={() => tier, (v) => (tier = (v ?? '') as Tier)}
	/>
	<TextField label="DNP reason" bind:value={dnp} />
	{#snippet actions()}<Button
			variant="secondary"
			onclick={() => (assessmentTeam = null)}>Cancel</Button
		><Button disabled={!mayEdit} onclick={saveAssessment}>Save</Button
		>{/snippet}
</Dialog>
<Dialog bind:open={importOpen} title="Import picklist order">
	<p>
		Paste a CSV with team numbers in the first column. All remaining event teams
		stay at the bottom.
	</p>
	<textarea aria-label="CSV content" rows="8" bind:value={csvText}></textarea>
	{#if error}<p role="alert">{error}</p>{/if}
	{#snippet actions()}<Button
			variant="secondary"
			onclick={() => (importOpen = false)}>Cancel</Button
		><Button disabled={!mayEdit} onclick={importCsv}>Import</Button>{/snippet}
</Dialog>
<Dialog bind:open={historyOpen} title="Picklist revision history">
	{#if shared}{#if historyLoading}<p>
				Loading history…
			</p>{/if}{#each history as h (h.revision)}<div class="config-row">
				<span>{new Date(h.createdAt).toLocaleString()}</span><Button
					variant="secondary"
					disabled={!mayEdit}
					onclick={() => restore(h.revision)}>Restore</Button
				>
			</div>{:else}<p>No recorded edits yet.</p>{/each}
	{:else}<p>{localHistory.length} local edit snapshots</p>
		<Button disabled={!mayEdit || !localHistory.length} onclick={undoLocal}
			>Undo last edit</Button
		>{/if}
	{#snippet actions()}<Button
			variant="secondary"
			onclick={() => (historyOpen = false)}>Done</Button
		>{/snippet}
</Dialog>

<style>
	.workspace {
		--table-base: var(--mg-base, #1f1f1f);
		position: relative;
		--table-muted: var(--mg-fg-secondary, #a7a7a7);
		--table-ink: var(--mg-fg-primary, #e6e6e6);
		--table-line: color-mix(
			in srgb,
			var(--mg-line-subtle, #424242) 62%,
			transparent
		);
		display: flex;
		flex-direction: column;
		flex: 1;
		gap: 10px;
		min-height: 0;
		min-width: 0;
	}
	.toolbar {
		display: flex;
		flex-shrink: 0;
		align-items: center;
		gap: 12px;
		min-height: 44px;
		padding: 2px 0 10px;
	}
	.search {
		width: 254px;
		max-width: 32vw;
		min-width: 140px;
	}
	.tools {
		display: flex;
		align-items: center;
		gap: 4px;
	}
	.grow {
		flex: 1;
	}
	.tool {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 42px;
		height: 42px;
		border-radius: 8px;
		color: var(--table-muted);
		position: relative;
		padding: 0 8px;
	}
	.tool:hover,
	.tool.active,
	.tool[aria-pressed='true'] {
		background: var(--mg-control-selected, #353535);
		color: var(--table-ink);
	}
	.sort-chip {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		white-space: nowrap;
		font-size: 12px;
		padding: 5px 8px;
		border-radius: 5px;
		background: var(--mg-surface, #292929);
		color: var(--table-muted);
	}

	.badge {
		font-size: 10px;
		position: absolute;
		right: 3px;
		top: 2px;
		color: var(--mg-primary, #b59aff);
	}
	.status,
	.presence,
	.footer-info,
	.mode,
	.team-count {
		font-size: 12px;
		color: var(--table-muted);
	}
	.team-count {
		white-space: nowrap;
		font-weight: 500;
	}
	.status {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		white-space: nowrap;
		padding-left: 12px;
		border-left: 1px solid var(--table-line);
	}
	.status .dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: #858585;
	}
	.status .dot.online {
		background: #8ab797;
	}
	.sep {
		opacity: 0.6;
	}
	.mode {
		color: var(--mg-primary, #b59aff);
		white-space: nowrap;
	}
	.error {
		color: var(--mg-fg-danger, #fa9999);
		margin: 0;
		font-size: 12px;
	}
	.split {
		display: grid;
		flex: 1;
		min-height: 0;
		grid-template-columns: minmax(0, 1fr);
		gap: 22px;
		align-items: stretch;
	}
	.split.inspecting {
		grid-template-columns: minmax(0, 1fr) clamp(265px, 27vw, 320px);
	}
	.table-wrap {
		overflow: auto;
		isolation: isolate;
		min-height: 0;
		min-width: 0;
		border-top: 1px solid var(--table-line);
		scrollbar-width: thin;
	}
	.table-wrap table {
		border-collapse: separate;
		border-spacing: 0;
		width: max-content;
		font-size: 14px;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.table-wrap th,
	.table-wrap td {
		height: 52px;
		box-sizing: border-box;
		padding: 0 10px;
		border-bottom: 1px solid var(--table-line);
		text-align: left;
		background: var(--table-base);
	}
	.table-wrap tbody td {
		vertical-align: top;
	}
	.table-wrap table.heatmapped tbody td {
		border-bottom-color: transparent;
	}
	/* Keep the translucent palette over an opaque surface, not over scrolling cells. */
	.table-wrap table.heatmapped tbody td.rank-col {
		background-image: linear-gradient(
			var(--rank-tint, transparent),
			var(--rank-tint, transparent)
		);
	}
	.table-wrap tbody td.numeric,
	.table-wrap tbody td.rank-col {
		padding-top: 16px;
		line-height: 20px;
	}

	.table-wrap th {
		height: 40px;
		position: sticky;
		top: 0;
		z-index: 8;
		background: var(--table-base);
		color: var(--table-muted);
		font-size: 12px;
		font-weight: 500;
		line-height: 1.2;
		white-space: nowrap;
	}
	:global(.mg2-menu[aria-label='Add column']) {
		box-shadow: none;
		max-height: min(420px, calc(100dvh - 16px));
		width: max-content;
		min-width: 158px;
		max-width: min(360px, calc(100vw - 16px));
		overflow-x: hidden;
	}
	.team-add-column {
		position: absolute;
		right: 6px;
		top: 50%;
		transform: translateY(-50%);
		display: flex;
		align-items: center;
	}
	.team-add-column.append-target .add-column-button {
		outline: 1px solid var(--mg-primary, #b59aff);
	}
	.add-column-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 30px;
		height: 30px;
		border-radius: 5px;
	}

	.metric-menu-level {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		animation: metric-menu-enter 150ms cubic-bezier(0.2, 0.75, 0.3, 1) both;
	}
	@keyframes metric-menu-enter {
		from {
			opacity: 0;
			transform: translateX(6px);
		}
		to {
			opacity: 1;
			transform: translateX(0);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.metric-menu-level {
			animation: none;
		}
	}
	:global(.mg2-menu[aria-label='Add column'] .mg2-menu-item) {
		width: auto;
		min-width: 0;
		max-width: 100%;
		padding-inline: 10px 18px;
	}
	:global(.mg2-menu[aria-label='Add column'] .mg2-menu-separator) {
		width: 100%;
		min-width: 0;
	}
	:global(
		.mg2-menu[aria-label='Add column'] .mg2-menu-separator > .mg2-divider
	) {
		max-width: none;
		margin-inline: 8px;
	}

	:global(.mg2-menu[aria-label='Add column'] .mg2-menu-label) {
		white-space: normal;
		overflow-wrap: anywhere;
	}
	.lovat-provider-logo {
		transform: scale(1.17);
	}
	.source-attribution {
		display: block;
		color: var(--table-muted);
		font-size: 11px;
		padding: 7px 10px;
		text-align: left;
	}
	.provider-logo {
		object-fit: contain;
		border-radius: 3px;
	}
	.add-column-button:hover {
		background: var(--mg-control-selected, #353535);
	}
	.column-header {
		display: flex;
		align-items: center;
		width: 100%;
		white-space: nowrap;
	}
	.table-wrap th[data-column].numeric {
		/* Symmetrical clearance keeps the label centered over its values. */
		padding-inline: 19px;
	}
	.numeric .column-header {
		justify-content: center;
	}
	.table-wrap th[data-column].minimized-column,
	.table-wrap td.minimized-column {
		width: 32px;
		min-width: 32px;
		max-width: 32px;
		padding-inline: 2px;
	}
	.table-wrap th.minimized-column .column-header {
		justify-content: center;
	}
	.minimized-button {
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 24px;
		border-radius: 4px;
	}
	.minimized-button:hover {
		background: var(--mg-control-selected, #353535);
	}
	.table-wrap td.minimized-cell {
		background: color-mix(in srgb, var(--table-base) 94%, var(--table-muted));
	}
	.table-wrap th[data-column] {
		cursor: grab;
		touch-action: pan-y;
		user-select: none;
	}
	.column-title {
		cursor: grab;
	}
	.table-wrap th.column-dragging {
		cursor: grabbing;
	}
	.table-wrap th.placing-before::before,
	.table-wrap th.placing-after::after {
		content: '';
		position: absolute;
		inset-block: 0;
		inset-inline-start: 0;
		width: 2px;
		background: var(--mg-primary, #b59aff);
		z-index: 6;
	}
	.table-wrap th.placing-after::after {
		inset-inline-start: auto;
		inset-inline-end: 0;
	}
	.column-placement-ghost {
		position: absolute;
		z-index: 50;
		pointer-events: none;
		display: flex;
		flex-direction: column;
		align-items: center;
		min-width: 140px;
		max-width: 220px;
		white-space: normal;
		text-align: center;
		gap: 3px;
		padding: 9px 12px;
		border: 1px solid var(--mg-primary, #b59aff);
		border-radius: 7px;
		background: var(--mg-control-selected, #353535);
		color: var(--table-ink);
	}
	.column-placement-ghost strong {
		font-size: 13px;
		font-weight: 500;
		line-height: 16px;
	}
	.column-placement-ghost small,
	.column-placement-ghost span {
		font-size: 11px;
		color: var(--table-muted);
		line-height: 14px;
	}

	.column-title {
		display: inline-flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		white-space: nowrap;
		text-align: center;
	}
	.table-wrap .two-line-header th {
		height: 48px;
		vertical-align: top;
		padding-top: 9px;
		padding-bottom: 7px;
	}
	.table-wrap .three-line-header th {
		height: 64px;
	}
	.table-wrap .three-line-header th:not(.form-column) {
		padding-top: 25px;
	}
	.column-form-name {
		font-size: 11px;
		line-height: 14px;
		font-weight: 400;
		color: var(--table-muted);
	}
	.column-title-main {
		line-height: 16px;
		position: relative;
		display: inline-flex;
		align-items: center;
	}
	.column-sort-icon {
		position: absolute;
		left: calc(100% + 2px);
		top: 0;
		display: inline-flex;
	}
	.column-statistic {
		font-size: 10px;
		line-height: 12px;
		font-weight: 400;
		color: var(--table-muted);
	}

	.drag-preview .table-wrap th[data-column],
	.drag-preview .table-wrap td[data-column],
	.drag-preview .table-wrap tr[data-team] {
		transition: transform 140ms cubic-bezier(0.2, 0.75, 0.3, 1);
	}
	.table-wrap td[data-column] {
		position: relative;
	}
	.drag-preview .table-wrap th.column-dragging,
	.drag-preview .table-wrap td.column-dragging {
		transition: none;
		z-index: 4;
		background: var(--mg-control-selected, #353535);
		outline: 1px solid var(--table-line);
		outline-offset: -1px;
	}
	.drag-preview .table-wrap th.column-dragging {
		z-index: 9;
		cursor: grabbing;
	}
	.drag-preview .table-wrap tr.dragging-row {
		position: relative;
		z-index: 4;
		transition: none;
	}
	.table-wrap tr.dragging-row td {
		background: var(--mg-control-selected, #353535);
	}
	@media (prefers-reduced-motion: reduce) {
		.drag-preview .table-wrap th[data-column],
		.drag-preview .table-wrap td[data-column],
		.drag-preview .table-wrap tr[data-team] {
			transition: none;
		}
	}

	th button {
		font-weight: inherit;
		padding: 0;
		text-align: inherit;
	}
	th button:hover {
		color: var(--table-ink);
	}
	.table-wrap .rank-col {
		position: sticky;
		left: 0;
		width: 56px;
		min-width: 56px;
		max-width: 56px;
		padding: 0 10px;
		text-align: center;
		color: var(--table-muted);
		z-index: 6;
	}
	.table-wrap .team-col {
		position: sticky;
		left: 56px;
		min-width: 164px;
		width: 220px;
		padding: 0 12px 0 6px;
		z-index: 6;
	}
	.table-wrap th.rank-col,
	.table-wrap th.team-col {
		z-index: 10;
	}
	.rank-number {
		display: block;
		font-size: 14px;
		font-weight: 500;
	}
	.row-grip {
		display: flex;
		position: absolute;
		left: 1px;
		top: 18px;
		color: var(--table-muted);
	}
	.row-grip {
		opacity: 0;
		cursor: grab;
		touch-action: none;
		padding: 0;
		width: 16px;
		height: 20px;
	}
	tr:hover .row-grip,
	tr:has(.row-grip:focus-visible) .row-grip,
	tr.dragging-row .row-grip {
		opacity: 1;
	}
	.table-wrap td.numeric,
	.table-wrap th.numeric {
		text-align: center;
		min-width: 67px;
	}
	.table-wrap .record-column {
		min-width: 80px;
	}
	.table-wrap .score-column {
		min-width: 80px;
	}
	.metric-cell {
		display: inline-flex;
		align-items: center;
		justify-content: flex-end;
		position: relative;
		padding: 0;
		min-height: 20px;
		line-height: 20px;
		white-space: nowrap;
	}
	.metric-chevron {
		display: inline-flex;
		opacity: 0;
		position: absolute;
		right: -11px;
		top: 3px;
		color: var(--table-muted);
		pointer-events: none;
	}
	.metric-cell:hover .metric-chevron,
	.metric-cell:focus-visible .metric-chevron,
	.metric-cell[aria-expanded='true'] .metric-chevron {
		opacity: 1;
	}
	.metric-cell[aria-expanded='true'] {
		color: var(--mg-primary, #b59aff);
	}
	/* A spanning detail row must not drive the widths of the individual columns. */
	.table-wrap .metric-detail-row td > :global(*) {
		contain: inline-size;
	}
	.table-wrap .metric-detail-row td {
		padding: 0;
		white-space: normal;
		position: static;
	}

	.table-wrap td.score {
		font-weight: 600;
		font-size: 15px;
		color: var(--table-ink);
	}
	.missing {
		color: var(--table-muted);
		color: color-mix(in srgb, var(--table-muted) 65%, var(--table-base));
	}
	.team {
		display: flex;
		align-items: center;
		gap: 8px;
		text-align: left;
		width: 100%;
		min-height: 51px;
		padding: 3px 0;
		white-space: nowrap;
	}
	.team-identity {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		gap: 2px;
	}
	.team-number-line {
		display: flex;
		align-items: baseline;
		gap: 5px;
		white-space: nowrap;
	}
	.event-rank {
		font-size: 11px;
		color: var(--table-muted);
		font-weight: 400;
	}

	.team strong {
		font-weight: 600;
		font-size: 17px;
		line-height: 20px;
		color: var(--table-ink);
	}
	.team small {
		max-width: 142px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--table-muted);
		font-size: 12px;
		line-height: 16px;
	}
	.tier,
	.dnp {
		font-size: 11px;
		padding: 2px 5px;
		border-radius: 4px;
		background: #363239;
		color: var(--mg-primary, #b59aff);
	}
	.dnp {
		color: #dba3a3;
		background: #483030;
	}
	.table-wrap tr:hover td {
		background-color: color-mix(in srgb, var(--table-base) 92%, #fff);
	}
	.table-wrap tr.chosen td {
		background-color: color-mix(in srgb, var(--table-base) 90%, #b59aff);
	}
	.table-wrap tr.chosen td.rank-col {
		box-shadow: inset 3px 0 var(--mg-primary, #b59aff);
	}
	tr.excluded .team strong {
		text-decoration: line-through;
	}
	.inspecting .table-wrap .team-col {
		width: 154px;
		min-width: 142px;
		padding-right: 8px;
	}
	.inspecting .team small {
		max-width: 100px;
	}
	.inspecting .table-wrap td.numeric,
	.inspecting .table-wrap th.numeric {
		min-width: 54px;
		padding-inline: 7px;
	}
	.inspecting .table-wrap .score-column,
	.inspecting .table-wrap .record-column {
		min-width: 66px;
	}
	.inspecting .table-wrap th.numeric {
		white-space: normal;
	}

	.table-wrap .note-col:not(.minimized-column),
	.table-wrap .note {
		width: var(--note-width, 320px);
		min-width: var(--note-width, 320px);
		max-width: var(--note-width, 320px);
	}
	.inspecting .table-wrap .note-col:not(.minimized-column),
	.inspecting .table-wrap .note {
		width: var(--note-width, 260px);
		min-width: var(--note-width, 260px);
		max-width: var(--note-width, 260px);
	}
	.inline-note {
		display: flex;
		align-items: flex-start;
		gap: 5px;
		padding: 5px 0;
		flex-wrap: wrap;
		min-width: 0;
	}
	.inline-note textarea {
		flex: 1;
		min-width: 85px;
		max-width: 100%;
		resize: none;
		overflow: hidden;
		min-height: 50px;
		border: 1px solid var(--mg-primary, #b59aff);
		border-radius: 5px;
		background: var(--mg-surface, #292929);
		font: inherit;
		line-height: 18px;
		padding: 6px 8px;
		box-sizing: border-box;
	}
	.inline-note-actions {
		display: flex;
		flex-direction: column;
		gap: 0;
	}
	.inline-note-actions button {
		width: 26px;
		height: 24px;
		border-radius: 4px;
	}
	.inline-note-actions button:hover {
		background: var(--mg-control-selected, #353535);
	}
	.inline-note-actions button:last-child {
		color: var(--mg-primary, #b59aff);
	}
	.note-conflict {
		flex-basis: 100%;
		display: grid;
		gap: 4px;
		white-space: normal;
		font-size: 12px;
		padding: 5px 0;
	}
	.note-conflict span {
		overflow-wrap: anywhere;
		color: var(--table-muted);
	}
	.note-conflict button {
		text-align: left;
		color: var(--mg-primary, #b59aff);
		padding: 4px 0;
	}

	button {
		font: inherit;
		color: inherit;
		background: none;
		border: 0;
		cursor: pointer;
	}
	button:disabled {
		opacity: 0.5;
		cursor: default;
	}
	button:focus-visible {
		outline: 2px solid var(--mg-primary, #b59aff);
		outline-offset: 1px;
	}
	.details {
		min-width: 0;
		min-height: 0;
		overflow: auto;
		border-left: 1px solid var(--table-line);
		padding-left: 20px;
		scrollbar-width: thin;
	}
	.team-tools {
		display: flex;
		align-items: center;
		padding: 0;
		gap: 2px;
	}
	.assessment-reason {
		display: flex;
		gap: 7px;
		align-items: center;
		font-size: 13px;
		color: #dba3a3;
		margin: 8px 0;
	}
	.notes-detail {
		margin: 0 0 18px;
	}
	.notes-detail h3,
	.compare h3 {
		margin: 0 0 8px;
		font-size: 15px;
		font-weight: 500;
	}
	.note-detail-button {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		text-align: left;
		padding: 10px 12px;
		border-radius: 8px;
		background: var(--mg-surface, #292929);
		margin-bottom: 6px;
	}
	.note-detail-button:hover {
		background: var(--mg-control-selected, #353535);
	}
	.note-detail-button > span {
		min-width: 0;
		display: grid;
		gap: 3px;
	}
	.note-detail-button strong {
		font-size: 12px;
		font-weight: 500;
		color: var(--table-muted);
	}
	.note-detail-text {
		font-size: 13px;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.compare {
		padding: 6px 0;
		overflow: auto;
	}
	.compare table {
		border-spacing: 0;
		width: 100%;
		font-size: 13px;
	}
	.compare th,
	.compare td {
		padding: 9px 5px;
		text-align: right;
		border-bottom: 1px solid var(--table-line);
	}
	.compare th:first-child,
	.compare td:first-child {
		text-align: left;
	}
	.footer-info {
		display: flex;
		gap: 6px;
		align-items: center;
		flex-shrink: 0;
	}
	.footer-info button {
		margin-left: auto;
		font-size: 12px;
		color: var(--mg-primary, #b59aff);
		display: inline-flex;
		gap: 4px;
		align-items: center;
	}

	.config {
		display: grid;
		gap: 8px;
		max-height: 60vh;
		overflow: auto;
	}
	.config-row {
		display: flex;
		justify-content: space-between;
		gap: 8px;
		align-items: center;
	}
	.config-row span {
		flex: 1;
	}
	.config-row input {
		width: 60px;
	}
	.config h3 {
		margin: 12px 0 2px;
	}
	textarea {
		width: 100%;
		color: inherit;
		background: var(--mg-surface, #252525);
		border: 1px solid #666;
		padding: 8px;
	}
	.row-menu {
		position: absolute;
		z-index: 2000;
		width: 242px;
		padding: 6px;
		background: var(--mg-surface, #292929);
		color: var(--mg-fg-primary, #e6e6e6);
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		display: grid;
		gap: 2px;
		max-height: calc(100dvh - 16px);
		overflow: auto;
	}
	.menu-title {
		padding: 6px 9px;
		font-size: 12px;
		color: var(--mg-fg-secondary, #aaa);
	}
	.row-menu button {
		display: flex;
		align-items: center;
		gap: 10px;
		text-align: left;
		padding: 8px 9px;
		min-height: 34px;
		border-radius: 5px;
		font-size: 13px;
	}
	.row-menu button:hover:not(:disabled),
	.row-menu button:focus-visible {
		background: var(--mg-control-selected, #353535);
	}
	.row-menu hr {
		border: 0;
		border-top: 1px solid var(--mg-line-subtle, #424242);
		margin: 3px 0;
	}
	.row-menu .remove-team {
		color: #f1a0a0;
	}

	@media (max-width: 1000px) {
		.split.inspecting {
			grid-template-columns: minmax(0, 1fr) 270px;
			gap: 14px;
		}
		.status {
			display: none;
		}
	}
	@media (max-width: 760px) {
		.split.inspecting {
			grid-template-columns: minmax(0, 1fr);
		}
		.details {
			max-height: none;
			padding-left: 0;
			border-left: none;
		}
		.workspace {
			flex: none;
		}
		.split {
			flex: none;
		}
		.table-wrap {
			max-height: 65vh;
		}
		.toolbar {
			flex-wrap: wrap;
		}
	}
	@media print {
		.toolbar,
		.details,
		.presence,
		.footer-info {
			display: none !important;
		}
		.split {
			display: block;
		}
		.table-wrap {
			max-height: none;
			overflow: visible;
			border: none;
		}
		.table-wrap th,
		.table-wrap td {
			position: static !important;
			color: #000 !important;
			background: #fff !important;
			padding: 4px;
			font-size: 9px;
		}
		.table-wrap table {
			width: 100%;
			white-space: normal;
		}
	}
</style>
