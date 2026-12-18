<script lang="ts">
	import {
		Button,
		SearchField,
		Select,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import type { Scout } from '#lib/models/types.ts';

	interface ReportRow {
		id: string;
		team: number;
		match: string;
		scouter: string;
		receivedAt: string | null;
		flagged?: boolean;
	}
	let {
		rows,
		roster,
		event,
		loading,
		query = $bindable(''),
		scouter = $bindable(null),
		open,
	}: {
		rows: ReportRow[];
		roster: Scout[];
		event: string | undefined;
		loading: boolean;
		query?: string;
		scouter?: string | null;
		open: (report: ReportRow) => void;
	} = $props();

	const items = $derived([
		{ value: 'all', label: 'All scouters' },
		...roster.map((person) => ({ value: person.id, label: person.name })),
	]);
	function received(iso: string | null) {
		const timestamp = iso ? new Date(iso) : null;
		return timestamp && Number.isFinite(timestamp.getTime())
			? timestamp.toLocaleTimeString(undefined, {
					hour: 'numeric',
					minute: '2-digit',
				})
			: '—';
	}
</script>

<div class="scout-tools">
	<div class="scout-search">
		<SearchField
			label="Search responses"
			placeholder="Search responses"
			bind:value={query}
		/>
	</div>
	<Select
		label="Scouter"
		{items}
		bind:value={
			() => scouter ?? 'all',
			(value) => (scouter = !value || value === 'all' ? null : value)
		}
	/>
</div>
<div class="scout-columns">
	<section class="scout-panel">
		<h2><Icon name="description" size={16} />Received reports</h2>
		{#if rows.length}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard users can scroll this named region.) -->
			<div
				class="scout-table-scroll"
				tabindex="0"
				role="region"
				aria-label="Received reports"
			>
				<table class="scout-table">
					<thead
						><tr
							>{#each ['Match', 'Team', 'Scouter', 'Event', 'Received', 'Status'] as column (column)}<th
									scope="col">{column}</th
								>{/each}</tr
						></thead
					>
					<tbody>
						{#each rows as report (report.id)}
							<tr>
								<td
									><button
										class="scout-link"
										onclick={() => open(report)}
										aria-label={'Open ' +
											report.match +
											' report for team ' +
											report.team}>{report.match}</button
									></td
								>
								<td>{report.team}</td><td>{report.scouter}</td><td
									>{event ?? '—'}</td
								><td>{received(report.receivedAt)}</td>
								<td
									class:flagged={report.flagged}
									class:received={!report.flagged}
									>{#if report.flagged}<Icon name="flag" size={14} fill /> Flagged{:else}Received{/if}</td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else if !loading}
			{#if query.trim() || scouter}
				<EmptyState title="No matching responses">
					{#snippet action()}
						<Button
							variant="secondary"
							onclick={() => {
								query = '';
								scouter = null;
							}}>Reset filters</Button
						>
					{/snippet}
				</EmptyState>
			{:else}<EmptyState title="No responses" />{/if}
		{/if}
	</section>
	<aside class="scout-panel">
		<h2>Selected event</h2>
		<div class="scout-meta">Scope</div>
		<div>{event ?? 'No event'}</div>
	</aside>
</div>

<style>
	table {
		min-width: 470px;
	}
	td.received {
		color: var(--mg-success, #8ddba4);
	}
	td.flagged {
		color: var(--mg-danger, #ff9d9d);
		white-space: nowrap;
	}
</style>
