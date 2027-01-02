<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		Button,
		Dialog,
		TextField,
		SearchField,
		Select,
		Checkbox,
	} from '@highlanderrobotics/magnolia-svelte/v2';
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
		heatmap = $state(true);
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
		<SearchField
			label="Search teams"
			placeholder="Search teams"
			bind:value={query}
		/>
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
		<Button variant="secondary" onclick={() => (columnsOpen = true)}
			>Columns &amp; weights</Button
		>
		<Button variant="secondary" onclick={() => reload++}>Refresh metrics</Button
		>
	</div>
	<div class="toolbar secondary">
		<span class="status" role="status"
			>{shared
				? pending
					? 'Saving…'
					: ready
						? 'Shared · live updates'
						: 'Offline / reconnecting'
				: 'Personal workspace'}</span
		>
		{#if admin && !shared && session.data.kind === 'api'}<Button
				disabled={!mayEdit || !roster.length}
				onclick={() => commit(doc, 'edit', true)}>Share workspace</Button
			>{/if}
		{#if admin}<Button
				variant="secondary"
				disabled={!mayEdit}
				onclick={() =>
					changeMode(doc.mode === 'manual' ? 'weighted' : 'manual')}
				>{doc.mode === 'manual' ? 'Manual order' : 'Weighted order'}</Button
			>
			<Button
				variant="secondary"
				disabled={!mayEdit}
				onclick={() => {
					personal = !personal;
					if (personal && !personalOrder.length) {
						personalOrder = [...ranked];
						saveDraft(partition, 'workspace-personal-order', personalOrder);
					}
				}}>{personal ? 'Return to master' : 'Personal draft'}</Button
			>
			{#if personal}<Button
					disabled={!mayEdit}
					onclick={async () => {
						if (
							await commit({ ...clone(doc), teams: [...order], mode: 'manual' })
						)
							personal = false;
					}}>Merge draft into master</Button
				>{/if}
			<Button
				variant="secondary"
				disabled={!mayEdit}
				onclick={() => (importOpen = true)}>Import CSV</Button
			>
		{/if}
		{#if admin}<Button
				variant="secondary"
				disabled={!mayEdit}
				onclick={() => onduplicate(clone(doc), ranked)}
				>Duplicate workspace</Button
			>{/if}
		<Button variant="secondary" onclick={showHistory}>History</Button>
		<Button variant="secondary" onclick={exportCsv}>Export CSV</Button>
		<Button variant="secondary" onclick={() => window.print()}>Print</Button>
		<Checkbox
			label="Color scales"
			checked={heatmap}
			onchange={() => (heatmap = !heatmap)}
		/>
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
	<div class="split">
		<div class="table-wrap">
			<table aria-label="Tournament picklist">
				<thead
					><tr
						><th scope="col">#</th><th
							aria-sort={sort === 'team'
								? ascending
									? 'ascending'
									: 'descending'
								: 'none'}
							><button onclick={() => changeSort('team')}>Team</button></th
						><th scope="col">Pick score</th><th scope="col">Record</th><th
							scope="col">Tier</th
						><th scope="col">DNP</th><th scope="col">Pin</th><th>Compare</th
						>{#each columns as c (c.id)}<th
								aria-sort={sort === c.id
									? ascending
										? 'ascending'
										: 'descending'
									: 'none'}
								><button onclick={() => changeSort(c.id)}
									>{c.label}{sort === c.id
										? ascending
											? ' ↑'
											: ' ↓'
										: ' ↕'}</button
								></th
							>{/each}{#each doc.noteColumns as c (c.id)}<th scope="col"
								>{c.name}</th
							>{/each}{#if admin}<th scope="col">Move</th>{/if}</tr
					></thead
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
							<td>{rankMap.get(n)}</td><td
								><button class="team" onclick={() => (selected = n)}
									>{n}<small>{row.team.name}</small></button
								></td
							><td>{scores[n] == null ? '—' : scores[n]!.toFixed(1)}</td><td
								>{session.standings.find(
									(x) => x.eventId === eventId && x.team.number === n,
								)?.record ?? '—'}</td
							>
							<td
								><button disabled={!mayEdit} onclick={() => editAssessment(n)}
									>{doc.assessments[n]?.tier || '—'}</button
								></td
							>
							<td class="note"
								><button disabled={!mayEdit} onclick={() => editAssessment(n)}
									>{doc.assessments[n]?.dnpReason || '—'}</button
								></td
							>
							<td
								><button
									disabled={!mayEdit}
									aria-label={'Pin ' + n}
									aria-pressed={doc.pinned.includes(n)}
									onclick={() => togglePin(n)}
									>{doc.pinned.includes(n) ? '★' : '☆'}</button
								></td
							>
							<td
								><button
									aria-label={'Compare ' + n}
									aria-pressed={compare.includes(n)}
									onclick={() => toggleCompare(n)}
									>{compare.includes(n) ? '✓' : '+'}</button
								></td
							>
							{#each columns as c (c.id)}{@const v = row.cells[c.id]}<td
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
										onclick={() => openNote(n, c.id)}
										>{l && l.clientId !== clientId
											? 'Editing · ' + l.editor
											: doc.notes[k] || 'Add note'}</button
									></td
								>{/each}
							{#if admin}<td
									><button
										aria-label={'Move ' + n + ' up'}
										disabled={!reorderable || order.indexOf(n) === 0}
										onclick={() => reorder(n, order[order.indexOf(n) - 1])}
										>↑</button
									><button
										aria-label={'Move ' + n + ' down'}
										disabled={!reorderable ||
											order.indexOf(n) === order.length - 1}
										onclick={() => reorder(n, order[order.indexOf(n) + 1])}
										>↓</button
									></td
								>{/if}
						</tr>
					{:else}<tr
							><td colspan={8 + columns.length + doc.noteColumns.length}
								>No teams match these filters.</td
							></tr
						>{/each}</tbody
				>
			</table>
		</div>
		<div class="details">
			{#if compared.length > 1}
				<aside aria-label="Compare selected teams" class="compare">
					<h3>Comparison</h3>
					<table>
						<thead
							><tr
								><th scope="col">Metric</th
								>{#each compared as r (r.team.number)}<th>{r.team.number}</th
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
				/>
				{#if selected !== null}<aside class="compare">
						<h3>Picklist notes</h3>
						{#each doc.noteColumns as c (c.id)}<p>
								<strong>{c.name}</strong><br />{doc.notes[
									selected + ':' + c.id
								] || '—'}
							</p>{/each}
					</aside>{/if}
			{/if}
		</div>
	</div>
	<small
		>TBA official results and authorized Lovat metrics. Unknown values remain
		blank; weighted criteria use cohort-normalized scores, not a match
		prediction. Personal drafts stay on this device until explicitly merged.</small
	>
</section>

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
					onclick={() => moveColumn(c.id, -1)}>↑</button
				><button disabled={!mayEdit} onclick={() => moveColumn(c.id, 1)}
					>↓</button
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
		gap: 10px;
		min-width: 0;
	}
	.toolbar {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
		align-items: center;
	}
	.toolbar > :global(*) {
		flex-shrink: 0;
	}
	.status,
	.presence,
	.workspace > small {
		color: var(--mg-fg-secondary, #aaa);
		font-size: 12px;
	}
	.secondary {
		padding-bottom: 8px;
		border-bottom: 1px solid var(--mg-line-subtle, #444);
	}
	.error {
		color: var(--mg-fg-danger, #fa9999);
		margin: 0;
	}
	.split {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(210px, 1fr);
		gap: 14px;
		align-items: start;
	}
	.table-wrap {
		overflow: auto;
		max-height: calc(100dvh - 220px);
		border: 1px solid var(--mg-line-subtle, #444);
		border-radius: 8px;
		min-height: 180px;
	}
	table {
		border-spacing: 0;
		width: 100%;
		font-size: 13px;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	th,
	td {
		padding: 8px 10px;
		border-bottom: 1px solid var(--mg-line-subtle, #444);
		text-align: left;
	}
	th {
		position: sticky;
		top: 0;
		z-index: 2;
		background: var(--mg-surface, #292929);
	}
	td,
	th {
		background-color: var(--mg-surface, #262626);
	}
	td:first-child,
	th:first-child {
		position: sticky;
		left: 0;
		min-width: 42px;
		z-index: 1;
	}
	td:nth-child(2),
	th:nth-child(2) {
		position: sticky;
		left: 42px;
		z-index: 1;
		min-width: 145px;
	}
	th:first-child,
	th:nth-child(2) {
		z-index: 3;
	}
	.team {
		display: grid;
		text-align: left;
		font-weight: 600;
	}
	.team small {
		max-width: 130px;
		text-overflow: ellipsis;
		overflow: hidden;
		opacity: 0.7;
		font-weight: 400;
	}
	button {
		font: inherit;
		color: inherit;
		background: none;
		border: 0;
		cursor: pointer;
	}
	button:disabled {
		opacity: 0.6;
		cursor: default;
	}
	button:focus-visible {
		outline: 2px solid var(--mg-primary, #b59aff);
	}
	tr.chosen td {
		box-shadow: inset 0 -1px var(--mg-primary, #b59aff);
	}
	tr.own-team td:nth-child(2) {
		color: var(--mg-primary, #b59aff);
	}
	tr.excluded td:nth-child(2) {
		text-decoration: line-through;
	}
	.note button {
		max-width: 180px;
		text-overflow: ellipsis;
		overflow: hidden;
		text-align: left;
	}
	.details {
		display: grid;
		gap: 12px;
		max-height: calc(100dvh - 220px);
		overflow: auto;
	}
	.compare {
		border: 1px solid var(--mg-line-subtle, #444);
		border-radius: 8px;
		padding: 12px;
		overflow: auto;
	}
	.compare h3 {
		margin: 0 0 8px;
	}
	.compare p {
		overflow-wrap: anywhere;
		font-size: 13px;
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
	@media (max-width: 850px) {
		.split {
			grid-template-columns: minmax(0, 1fr);
		}
		.details {
			max-height: none;
		}
	}
	@media print {
		.toolbar,
		.details,
		.presence {
			display: none !important;
		}
		.split {
			display: block;
		}
		.table-wrap {
			max-height: none;
			overflow: visible;
		}
		th,
		td {
			position: static !important;
			color: #000 !important;
			background: #fff !important;
			padding: 4px;
			font-size: 9px;
		}
		table {
			white-space: normal;
		}
	}
</style>
