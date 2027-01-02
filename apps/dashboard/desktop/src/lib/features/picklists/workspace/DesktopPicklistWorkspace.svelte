<script lang="ts">
	import { onMount, untrack } from 'svelte';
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
	import Icon from '#lib/components/Glyph.svelte';
	import type { DashboardSession } from '#lib/app/session.svelte.ts';
	import type { AppAction } from '#lib/app/actions.ts';
	import type { Picklist } from '../store.svelte.ts';
	import type { EventSchedule } from '#lib/data/model.ts';
	import type { RobotSeries } from '#lib/api/comparison-types.ts';
	import { readRobotSeries } from '#lib/api/comparison.ts';
	import { formatCell } from '#lib/features/strategy/comparison/model.ts';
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
		readWorkspace,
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
		scorePicklistRows,
	} from './metrics.ts';
	import PicklistTeamInspector from './PicklistTeamInspector.svelte';
	import { tiers, type Tier, type Assessments } from '../planning.ts';

	let {
		session,
		current,
		partition,
		onaction,
		onupdated,
		onduplicate,
	}: {
		session: DashboardSession;
		current: Picklist;
		partition: string;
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
		recent = $state('4'),
		heatmap = $state(false);
	let filtersOpen = $state(false),
		menuOpen = $state(false);
	const activeFilters = $derived(
		Number(!!filterTier) + Number(dnpMode !== 'all'),
	);
	let selected = $state<number | null>(null),
		compare = $state<number[]>([]);
	let dragging = $state<number | null>(null);
	let columnsOpen = $state(false),
		layoutName = $state(''),
		newColumn = $state(''),
		criterion = $state('');
	let noteKey = $state(''),
		noteText = $state(''),
		noteOpen = $state(false);
	let assessmentTeam = $state<number | null>(null),
		tier = $state<Tier>(''),
		dnp = $state('');
	let importOpen = $state(false),
		csvText = $state('');
	const mayEdit = $derived(admin && ready && !pending && roster.length > 0);
	const columns = $derived(
		normalizePicklistColumns(doc.columns).map((id) =>
			picklistMetricColumns.find((c) => c.id === id)!,
		),
	);
	const enabledMetrics = $derived(
		[
			...new Set(
				[...doc.columns, ...doc.criteria.map((c) => c.metric)].flatMap(
					(id) => picklistMetricColumns.find((c) => c.id === id)?.metric ?? [],
				),
			),
		].sort(),
	);
	const metricKey = $derived(enabledMetrics.join(','));
	const rosterKey = $derived(
		roster
			.map((t) => t.number)
			.sort((a, b) => a - b)
			.join(','),
	);
	const dataRows = $derived(
		buildPicklistMetricRows(
			roster,
			session.standings,
			eventId,
			schedule,
			series,
			Number(recent),
		),
	);
	const computed = $derived(
		scorePicklistRows(
			dataRows,
			doc.criteria.map((c) => ({
				id: c.metric,
				weight: Math.abs(c.weight),
				direction: c.weight < 0 ? 'lower' : 'higher',
			})),
		),
	);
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
	const ranked = $derived(
		doc.mode === 'manual'
			? fullOrder
			: [...fullOrder].sort((a, b) => {
					const x = scores[a],
						y = scores[b];
					return x == null ? (y == null ? 0 : 1) : y == null ? -1 : y - x;
				}),
	);
	const order = $derived(
		personal ? mergeDraftOrder(personalOrder, ranked) : ranked,
	);
	const rankMap = $derived(new Map(order.map((n, i) => [n, i + 1])));
	const rows = $derived(
		order.flatMap((n) => dataRows.find((r) => r.team.number === n) ?? []),
	);
	const visible = $derived(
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
	const activeNotes = $derived(
		Object.entries(doc.leases).filter(([, l]) => l.expiresAt > leaseNow),
	);
	const selectedRow = $derived(
		dataRows.find((r) => r.team.number === selected),
	);
	const compared = $derived(
		compare.flatMap((n) => dataRows.find((r) => r.team.number === n) ?? []),
	);
	const reorderable = $derived(
		mayEdit &&
			!sort &&
			!query &&
			!filterTier &&
			dnpMode === 'all' &&
			(personal || doc.mode === 'manual'),
	);
	const ranges = $derived(
		Object.fromEntries(
			columns.map((c) => {
				const nums = dataRows
					.map((r) => r.cells[c.id]?.value)
					.filter((v): v is number => v != null && Number.isFinite(v));
				return [
					c.id,
					nums.length ? [Math.min(...nums), Math.max(...nums)] : null,
				];
			}),
		),
	);
	function color(id: string, value: number | null | undefined) {
		const range = ranges[id];
		if (!heatmap || value == null || !range || range[0] === range[1]) return '';
		const f = (value - range[0]) / (range[1] - range[0]);
		const good =
			id === 'rank' || id.includes('consistency:') || id === 'scoreSpread'
				? 1 - f
				: f;
		return (
			'background-color: rgba(' +
			(good > 0.5 ? '88,155,103' : '198,112,112') +
			',' +
			(Math.abs(good - 0.5) * 0.35).toFixed(2) +
			')'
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
		refreshError = '';
	}
	async function refresh() {
		if (!shared || pending || polling || !mounted) return;
		polling = true;
		const g = generation;
		try {
			const r = await readWorkspace(doc.id);
			if (!mounted || g !== generation || pending) return;
			if (!r) throw new Error('This shared workspace is unavailable.');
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
					schedule = result;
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
	function reorder(team: number, target: number) {
		if (!reorderable) return;
		const next = moveOrder(order, team, target);
		if (personal) {
			personalOrder = next;
			saveDraft(partition, 'workspace-personal-order', next);
		} else update({ teams: next });
	}
	function changeMode(mode: 'manual' | 'weighted') {
		if (mode !== doc.mode) update({ mode, teams: [...ranked] });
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
	async function openNote(number: number, column: string) {
		if (!mayEdit || noteOpen) return;
		const key = number + ':' + column;
		if (!doc.teams.includes(number)) {
			if (!(await commit({ ...clone(doc), teams: [...fullOrder] }))) return;
		}
		if (!(await leaseNote(key))) return;
		noteKey = key;
		noteText = doc.notes[key] ?? '';
		noteOpen = true;
	}
	async function closeNote(save = false) {
		if (!noteKey) {
			noteOpen = false;
			return;
		}
		if (pending) return;
		if (
			shared &&
			(!ready || activeLease(doc, noteKey)?.clientId !== clientId)
		) {
			if (!save) {
				noteOpen = false;
				noteKey = '';
				return;
			}
			if (!ready || !(await leaseNote(noteKey))) {
				error =
					'Your note is still here, but the lease was lost. Reconnect and retry.';
				return;
			}
		}
		const next = clone(doc);
		delete next.leases[noteKey];
		if (save) {
			if (noteText.trim()) next.notes[noteKey] = noteText.trim().slice(0, 500);
			else delete next.notes[noteKey];
		}
		if ((!shared && !save) || (await commit(next, save ? 'edit' : 'lease'))) {
			noteOpen = false;
			noteKey = '';
		}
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
	function addNoteColumn() {
		const name = newColumn.trim().slice(0, 60);
		if (
			!name ||
			doc.noteColumns.length >= 8 ||
			doc.noteColumns.some((c) => c.name === name)
		)
			return;
		update({
			noteColumns: [...doc.noteColumns, { id: crypto.randomUUID(), name }],
		});
		newColumn = '';
	}
	function removeColumn(id: string) {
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
	function moveColumn(id: string, delta: number) {
		const next = [...doc.columns],
			i = next.indexOf(id),
			j = i + delta;
		if (j < 0 || j >= next.length) return;
		[next[i], next[j]] = [next[j], next[i]];
		update({ columns: next });
	}
	function addMetric(id: string) {
		if (!id || doc.columns.includes(id) || doc.columns.length >= 14) return;
		update({ columns: [...doc.columns, id] });
	}
	function addCriterion() {
		if (
			!criterion ||
			doc.criteria.some((c) => c.metric === criterion) ||
			doc.criteria.length >= 12
		)
			return;
		update({ criteria: [...doc.criteria, { metric: criterion, weight: 1 }] });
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
				await commit({ ...old, leases: {}, restoreRevision: target }, 'restore')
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
	function exportCsv() {
		const header = [
			'Team',
			'Name',
			'Pick rank',
			'Pick score',
			'Tier',
			'DNP reason',
			...columns.map((c) => c.label),
			...doc.noteColumns.map((c) => c.name),
		];
		const lines = rows.map((r) => {
			const n = r.team.number;
			return [
				n,
				r.team.name,
				rankMap.get(n),
				scores[n] ?? '',
				doc.assessments[n]?.tier ?? '',
				doc.assessments[n]?.dnpReason ?? '',
				...columns.map((c) => r.cells[c.id]?.value ?? ''),
				...doc.noteColumns.map((c) => doc.notes[n + ':' + c.id] ?? ''),
			];
		});
		downloadText(
			doc.name + '.csv',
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

<section class="workspace" aria-label="Desktop picklist workspace">
	<div class="toolbar">
		<div class="search">
			<SearchField
				label="Search teams"
				placeholder="Search teams"
				bind:value={query}
			/>
		</div>
		<div class="tools">
			<button
				class="tool"
				aria-label="Filters"
				title="Filters"
				class:active={activeFilters > 0}
				onclick={() => (filtersOpen = true)}
				><Icon name="filter_list" size={24} />{#if activeFilters}<span
						class="badge">{activeFilters}</span
					>{/if}</button
			>
			<button
				class="tool"
				aria-label="Columns & weights"
				title="Columns & weights"
				onclick={() => (columnsOpen = true)}
				><Icon name="view_column" size={24} /></button
			>
			<button
				class="tool"
				aria-label="Refresh metrics"
				title="Refresh metrics"
				onclick={() => reload++}><Icon name="refresh" size={24} /></button
			>
		</div>
		<span class="grow"></span>
		{#if personal}<span class="mode">Personal draft</span><Button
				variant="secondary"
				disabled={!mayEdit}
				onclick={async () => {
					if (
						await commit({ ...clone(doc), teams: [...order], mode: 'manual' })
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
		{#if admin && !shared && session.data.kind === 'api'}<Button
				disabled={!mayEdit || !roster.length}
				onclick={() => commit(doc, 'edit', true)}>Share</Button
			>{/if}
		<Menu label="Picklist actions" bind:open={menuOpen}>
			{#snippet trigger(attrs)}<button
					{...attrs}
					class="tool"
					aria-label="More actions"
					title="More actions"><Icon name="more_horiz" size={24} /></button
				>{/snippet}
			{#if admin}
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
			<MenuItem
				label="History"
				onclick={() => {
					menuOpen = false;
					void showHistory();
				}}
			/>
			<MenuItem
				label="Export CSV"
				onclick={() => {
					menuOpen = false;
					exportCsv();
				}}
			/>
			<MenuItem
				label="Print"
				onclick={() => {
					menuOpen = false;
					window.print();
				}}
			/>
			<MenuSeparator />
			<MenuItem
				label={heatmap ? 'Hide color scales' : 'Show color scales'}
				onclick={() => {
					menuOpen = false;
					heatmap = !heatmap;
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
			{refreshError} Your last confirmed list remains visible.
		</p>{/if}
	{#if statsError}<p class="error">{statsError}</p>{/if}
	{#if statsLoading}<small role="status">Loading authorized metrics…</small
		>{/if}
	<div
		class="split"
		class:inspecting={selected !== null || compared.length > 1}
	>
		<div class="table-wrap">
			<table aria-label="Tournament picklist">
				<thead
					><tr>
						<th scope="col" class="rank-col">#</th>
						<th
							scope="col"
							class="team-col"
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
							></th
						>
						<th scope="col" class="numeric">Pick score</th>
						<th scope="col" class="numeric">Record</th>
						{#each columns as c (c.id)}
							<th
								scope="col"
								class="numeric"
								aria-sort={sort === c.id
									? ascending
										? 'ascending'
										: 'descending'
									: 'none'}
								><button title={c.label} onclick={() => changeSort(c.id)}
									>{c.id === 'rank'
										? 'Event rank'
										: c.id === 'scout:reportCoverage'
											? 'Coverage'
											: c.label}{#if sort === c.id}
										<Icon
											name={ascending ? 'arrow_up' : 'arrow_down'}
											size={14}
										/>{/if}</button
								></th
							>
						{/each}
						{#each doc.noteColumns as c (c.id)}<th scope="col" class="note-col"
								>{c.name}</th
							>{/each}
					</tr></thead
				>
				<tbody
					>{#each visible as row (row.team.number)}
						{@const n = row.team.number}
						<tr
							data-team={n}
							class:chosen={selected === n}
							class:excluded={!!doc.assessments[n]?.dnpReason}
							class:own-team={session.user?.team === n}
							draggable={reorderable}
							ondragstart={(e) => {
								dragging = n;
								e.dataTransfer?.setData('text/plain', String(n));
							}}
							ondragover={(e) => {
								if (reorderable) e.preventDefault();
							}}
							ondrop={(e) => {
								e.preventDefault();
								if (dragging !== null) reorder(dragging, n);
								dragging = null;
							}}
							ondragend={() => (dragging = null)}
						>
							<td class="rank-col"
								><span class="rank-number">{rankMap.get(n)}</span
								>{#if reorderable}<span class="row-grip" title="Drag to reorder"
										><Icon name="drag_indicator" size={16} /></span
									>{/if}</td
							>
							<td class="team-col"
								><button
									class="team"
									onclick={() => (selected = n)}
									onkeydown={(e) => {
										if (e.altKey && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
											e.preventDefault();
											const i = order.indexOf(n);
											const to = order[i + (e.key === 'ArrowUp' ? -1 : 1)];
											if (to !== undefined) reorder(n, to);
										}
									}}
								>
									{#if doc.pinned.includes(n)}<Icon
											name="star"
											size={16}
											fill
										/>{/if}<strong>{n}</strong><small>{row.team.name}</small>
									{#if doc.assessments[n]?.tier}<span class="tier"
											>{doc.assessments[n].tier}</span
										>{/if}{#if doc.assessments[n]?.dnpReason}<span class="dnp"
											>DNP</span
										>{/if}{#if compare.includes(n)}<Icon
											name="check_circle"
											size={16}
										/>{/if}
								</button></td
							>
							<td class="numeric score"
								>{scores[n] == null ? '—' : scores[n]!.toFixed(1)}</td
							>
							<td class="numeric"
								>{session.standings.find(
									(x) => x.eventId === eventId && x.team.number === n,
								)?.record ?? '—'}</td
							>
							{#each columns as c (c.id)}{@const v = row.cells[c.id]}<td
									class="numeric"
									class:missing={v?.value == null}
									style={color(c.id, v?.value)}
									title={v?.samples === undefined
										? ''
										: v.samples + '/' + v.eligible + ' matches'}
									>{formatCell(c.id, v?.value)}</td
								>{/each}
							{#each doc.noteColumns as c (c.id)}{@const k =
									n + ':' + c.id}{@const l = activeLease(doc, k, leaseNow)}<td
									class="note"
									><button
										disabled={!mayEdit || !!(l && l.clientId !== clientId)}
										title={l ? 'Editing: ' + l.editor : (doc.notes[k] ?? '')}
										aria-label={doc.notes[k]
											? 'Edit note: ' + doc.notes[k]
											: 'Add note'}
										onclick={() => openNote(n, c.id)}
										>{l && l.clientId !== clientId
											? 'Editing · ' + l.editor
											: doc.notes[k] || ''}{#if !doc.notes[k] && !l}<span
												class="note-placeholder"
												><Icon name="edit" size={18} /></span
											>{/if}</button
									></td
								>{/each}
						</tr>
					{:else}<tr
							><td colspan={4 + columns.length + doc.noteColumns.length}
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
						columnIds={doc.columns}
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
					</PicklistTeamInspector>
					{#if selected !== null}
						{#if doc.assessments[selected]?.dnpReason}<p
								class="assessment-reason"
							>
								{doc.assessments[selected].dnpReason}
							</p>{/if}
						<aside class="notes-detail">
							<h3>Picklist notes</h3>
							{#each doc.noteColumns as c (c.id)}<p>
									<strong>{c.name}</strong><br />{doc.notes[
										selected + ':' + c.id
									] || '—'}
								</p>{/each}
						</aside>
					{/if}
				{/if}
			</div>
		{/if}
	</div>
	<small class="footer-info"
		>{visible.length} of {rows.length} teams <span>·</span>
		{session.data.kind === 'mock' ? 'Sample preview' : 'TBA and Lovat data'}
		{#if compare.length === 1}<button onclick={() => (compare = [])}
				>1 selected for comparison ×</button
			>{/if}</small
	>
</section>
<Dialog bind:open={filtersOpen} title="Filters">
	<div class="config">
		<Select
			label="Tier"
			items={[
				{ value: '', label: 'All tiers' },
				...tiers.filter(Boolean).map((t) => ({ value: t, label: t })),
			]}
			bind:value={() => filterTier, (v) => (filterTier = v ?? '')}
		/>
		<Select
			label="DNP"
			items={[
				{ value: 'all', label: 'All teams' },
				{ value: 'exclude', label: 'Hide DNP' },
				{ value: 'only', label: 'DNP only' },
			]}
			bind:value={
				() => dnpMode, (v) => (dnpMode = (v ?? 'all') as typeof dnpMode)
			}
		/>
		<Select
			label="Recent matches"
			items={['3', '4', '5'].map((n) => ({ value: n, label: 'Last ' + n }))}
			bind:value={recent}
		/>
	</div>
	{#snippet actions()}<Button
			variant="secondary"
			onclick={() => {
				filterTier = '';
				dnpMode = 'all';
				recent = '4';
			}}>Reset</Button
		><Button onclick={() => (filtersOpen = false)}>Done</Button>{/snippet}
</Dialog>

<Dialog bind:open={columnsOpen} title="Columns, layouts and weighted criteria">
	<div class="config">
		<h3>Metric columns</h3>
		<Select
			label="Add metric"
			items={[
				{ value: '', label: 'Choose metric' },
				...picklistMetricColumns
					.filter((c) => !doc.columns.includes(c.id))
					.map((c) => ({ value: c.id, label: c.label })),
			]}
			bind:value={
				() => '',
				(v) => {
					if (v) addMetric(v);
				}
			}
		/>
		{#each columns as c (c.id)}<div class="config-row">
				<span>{c.label}</span><button
					disabled={!mayEdit}
					onclick={() => moveColumn(c.id, -1)}
					aria-label="Move column up"><Icon name="arrow_up" size={20} /></button
				><button
					disabled={!mayEdit}
					onclick={() => moveColumn(c.id, 1)}
					aria-label="Move column down"
					><Icon name="arrow_down" size={20} /></button
				><button
					disabled={!mayEdit}
					onclick={() =>
						update({ columns: doc.columns.filter((x) => x !== c.id) })}
					>Remove</button
				>
			</div>{/each}
		<Button
			variant="secondary"
			disabled={!mayEdit}
			onclick={() => update({ columns: [...defaultPicklistColumns] })}
			>Reset columns</Button
		>
		<h3>Saved layouts</h3>
		<TextField label="Layout name" bind:value={layoutName} /><Button
			disabled={!mayEdit || !layoutName.trim()}
			onclick={saveLayout}>Save layout</Button
		>
		{#each doc.layouts as l (l.name)}<div class="config-row">
				<span>{l.name}</span><button
					disabled={!mayEdit}
					onclick={() =>
						update({ columns: normalizePicklistColumns(l.columns) })}
					>Apply</button
				><button
					disabled={!mayEdit}
					onclick={() =>
						update({ layouts: doc.layouts.filter((x) => x.name !== l.name) })}
					>Remove</button
				>
			</div>{/each}
		<h3>Note columns</h3>
		<TextField label="Note column name" bind:value={newColumn} /><Button
			disabled={!mayEdit || !newColumn.trim() || doc.noteColumns.length >= 8}
			onclick={addNoteColumn}>Add note column</Button
		>
		{#each doc.noteColumns as c (c.id)}<div class="config-row">
				<span>{c.name}</span><button
					disabled={!mayEdit}
					onclick={() => removeColumn(c.id)}>Remove column &amp; notes</button
				>
			</div>{/each}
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
	open={noteOpen}
	title={'Edit note · Team ' + noteKey.split(':')[0]}
	onclose={() => closeNote(false)}
>
	<TextField label="Note" bind:value={noteText} />
	{#if error}<p role="alert">{error}</p>{/if}
	{#snippet actions()}<Button
			variant="secondary"
			disabled={pending}
			onclick={() => closeNote(false)}>Cancel</Button
		><Button
			disabled={pending || noteText.length > 500}
			onclick={() => closeNote(true)}>Save note</Button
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
		display: grid;
		gap: 8px;
		min-width: 0;
	}
	.toolbar {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 40px;
		padding: 0 0 8px;
		border-bottom: 1px solid var(--mg-line-subtle, #373737);
	}
	.search {
		width: 215px;
		max-width: 32vw;
		min-width: 125px;
	}
	.tools {
		display: flex;
		align-items: center;
		gap: 2px;
	}
	.grow {
		flex: 1;
	}
	.tool {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 40px;
		height: 40px;
		border-radius: 6px;
		color: var(--mg-fg-secondary, #aaa);
		position: relative;
		padding: 0 8px;
	}
	.tool:hover,
	.tool.active,
	.tool[aria-pressed='true'] {
		background: var(--mg-control-selected, #353535);
		color: var(--mg-fg-primary, #f2f2f2);
	}
	.badge {
		font-size: 10px;
		position: absolute;
		right: 0;
		top: 0;
		color: var(--mg-primary, #b59aff);
	}
	.status,
	.presence,
	.footer-info,
	.mode {
		font-size: 12px;
		color: var(--mg-fg-secondary, #aaa);
	}
	.status {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		white-space: nowrap;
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
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		align-items: start;
	}
	.split.inspecting {
		grid-template-columns: minmax(0, 1fr) 290px;
	}
	.table-wrap {
		overflow: auto;
		max-height: calc(100dvh - 174px);
		min-height: 180px;
		border-radius: 6px;
		border: 1px solid var(--mg-line-subtle, #3c3c3c);
		scrollbar-width: thin;
	}
	.table-wrap table {
		border-collapse: separate;
		border-spacing: 0;
		width: 100%;
		font-size: 13px;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.table-wrap th,
	.table-wrap td {
		height: 38px;
		box-sizing: border-box;
		padding: 0 12px;
		border-bottom: 1px solid
			color-mix(in srgb, var(--mg-line-subtle, #424242) 71%, transparent);
		text-align: left;
		background: var(--mg-surface, #252525);
	}
	.table-wrap th {
		height: 34px;
		position: sticky;
		top: 0;
		z-index: 2;
		background: #2c2c2e;
		color: var(--mg-fg-secondary, #b1b1b1);
		font-size: 12px;
		font-weight: 500;
		line-height: 1;
		white-space: nowrap;
	}
	th button {
		font-weight: inherit;
		padding: 0;
		text-align: inherit;
	}
	.table-wrap .rank-col {
		position: sticky;
		left: 0;
		width: 48px;
		min-width: 48px;
		max-width: 48px;
		padding: 0 8px;
		text-align: center;
		color: var(--mg-fg-secondary, #a4a4a4);
		z-index: 1;
	}
	.table-wrap .team-col {
		position: sticky;
		left: 48px;
		min-width: 210px;
		width: 250px;
		padding: 0 8px;
		z-index: 1;
		border-right: 1px solid var(--mg-line-subtle, #3c3c3c);
	}
	.table-wrap th.rank-col,
	.table-wrap th.team-col {
		z-index: 3;
	}
	.rank-number {
		display: block;
	}
	.row-grip {
		display: none;
		position: absolute;
		left: 2px;
		top: 10px;
		color: var(--mg-fg-secondary, #aaa);
	}
	tr:hover .row-grip {
		display: block;
	}
	tr:hover .rank-number {
		transform: translateX(6px);
	}
	.table-wrap td.numeric,
	.table-wrap th.numeric {
		text-align: right;
		min-width: 74px;
	}
	.table-wrap td.score {
		font-weight: 600;
	}
	.missing {
		color: var(--mg-fg-secondary, #777);
		opacity: 0.8;
	}
	.team {
		display: flex;
		align-items: center;
		gap: 8px;
		text-align: left;
		width: 100%;
		min-height: 38px;
		padding: 0 2px;
		white-space: nowrap;
	}
	.team strong {
		font-weight: 600;
		min-width: 34px;
		color: var(--mg-fg-primary, #e7e7e7);
	}
	.team small {
		max-width: 135px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--mg-fg-secondary, #a4a4a4);
		font-size: 12px;
	}
	.tier,
	.dnp {
		font-size: 10px;
		padding: 2px 4px;
		border-radius: 3px;
		background: #363239;
		color: var(--mg-primary, #b59aff);
	}
	.dnp {
		color: #dba3a3;
		background: #483030;
	}
	.table-wrap tr:hover td {
		background-color: #2c2c2f;
	}
	.table-wrap tr.chosen td {
		background-color: #33303b;
	}
	.table-wrap tr.chosen td.rank-col {
		box-shadow: inset 2px 0 var(--mg-primary, #b59aff);
	}
	tr.own-team .team strong {
		color: var(--mg-primary, #b59aff);
	}
	tr.excluded .team strong {
		text-decoration: line-through;
	}
	.table-wrap .note-col,
	.table-wrap .note {
		min-width: 165px;
		max-width: 240px;
	}
	.note button {
		display: block;
		max-width: 210px;
		min-height: 36px;
		width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		text-align: left;
		white-space: nowrap;
		padding: 0;
	}
	.note-placeholder {
		opacity: 0;
		color: var(--mg-fg-secondary, #888);
	}
	tr:hover .note-placeholder,
	.note button:focus-visible .note-placeholder {
		opacity: 0.7;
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
		display: grid;
		gap: 8px;
		max-height: calc(100dvh - 174px);
		overflow: auto;
		border: 1px solid var(--mg-line-subtle, #3c3c3c);
		border-radius: 6px;
		background: var(--mg-surface, #252525);
		align-self: start;
	}
	.team-tools {
		display: flex;
		align-items: center;
		padding: 0 0 6px;
		gap: 0;
	}
	.assessment-reason {
		font-size: 12px;
		margin: 0 12px;
		color: #dba3a3;
	}
	.notes-detail {
		border-top: 1px solid var(--mg-line-subtle, #3c3c3c);
		padding: 10px 14px;
	}
	.notes-detail h3,
	.compare h3 {
		margin: 0 0 8px;
		font-size: 14px;
		font-weight: 500;
	}
	.notes-detail p {
		overflow-wrap: anywhere;
		font-size: 12px;
		color: var(--mg-fg-secondary, #b1b1b1);
	}
	.compare {
		padding: 12px;
		overflow: auto;
	}
	.compare table {
		border-spacing: 0;
		width: 100%;
		font-size: 12px;
	}
	.compare th,
	.compare td {
		padding: 6px 4px;
		text-align: left;
		border-bottom: 1px solid var(--mg-line-subtle, #3c3c3c);
	}
	.footer-info {
		display: flex;
		gap: 6px;
		align-items: center;
	}
	.footer-info button {
		margin-left: auto;
		font-size: 12px;
		color: var(--mg-primary, #b59aff);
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
	@media (max-width: 1000px) {
		.split.inspecting {
			grid-template-columns: minmax(0, 1fr) 240px;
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
			white-space: normal;
		}
	}
</style>
