<script lang="ts">
	import {
		Badge,
		Button,
		SearchField,
		Select,
		Table,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import FormDesktopSplit from '#lib/features/forms/desktop/FormDesktopSplit.svelte';
	import FormDesktopFacts from '#lib/features/forms/desktop/FormDesktopFacts.svelte';
	import type { AssignmentTeam } from '../model.ts';
	let {
		teams,
		scouters,
		available,
		editable,
		onmove,
		onadd,
		onmanage,
		onauto,
	}: {
		teams: AssignmentTeam[];
		scouters: string[];
		available: string[];
		onadd: (name: string) => void;
		editable: boolean;
		onmove: (id: string, person: string) => void;
		onmanage?: () => void;
		onauto?: () => void;
	} = $props();
	const columns = [
		{ key: 'team', label: 'Team' },
		{ key: 'name', label: 'Name' },
		{ key: 'scouter', label: 'Scouter' },
		{ key: 'status', label: 'Status' },
	];
	let filter = $state<string | null>('All');
	let query = $state('');
	const statuses = ['All', 'Submitted', 'Assigned', 'Unassigned'];
	const rows = $derived(
		teams
			.map((t) => ({
				id: t.id,
				team: t.number,
				name: t.name,
				scouter: t.assignee,
				status: t.submitted
					? 'Submitted'
					: t.assignee === 'Unassigned'
						? 'Unassigned'
						: 'Assigned',
			}))
			.filter(
				(t) =>
					(filter === 'All' || filter === t.status) &&
					(t.team + ' ' + t.name)
						.toLowerCase()
						.includes(query.trim().toLowerCase()),
			),
	);
	const assigneeOptions = $derived(
		[
			...new Set(['Unassigned', ...scouters, ...teams.map((t) => t.assignee)]),
		].map((value) => ({ value, label: value })),
	);
	const count = $derived(
		teams.filter((t) => t.assignee === 'Unassigned').length,
	);
	const assigned = $derived(
		scouters.map((name) => ({
			label: name,
			value: teams.filter((t) => t.assignee === name).length + ' assigned',
		})),
	);
</script>

<div class="toolbar" aria-label="Team assignment filters">
	<SearchField
		label="Search teams"
		placeholder="Search teams"
		bind:value={query}
	/>
	<Select
		label="Assignment status"
		items={statuses.map((value) => ({
			value,
			label: value === 'All' ? 'All statuses' : value,
		}))}
		bind:value={filter}
	/>
</div>
<FormDesktopSplit title="Team coverage" sideTitle="Ready to assign">
	{#if rows.length}
		<div class="assignment-table">
			<Table caption="Team coverage" {columns} {rows}>
				{#snippet cell(row, key)}
					{#if key === 'scouter' && editable}
						<Select
							label={'Assign team ' + row.team}
							items={assigneeOptions}
							bind:value={
								() => String(row.scouter),
								(value) => onmove(String(row.id), value ?? 'Unassigned')
							}
						/>
					{:else if key === 'status'}
						<Badge
							label={String(row.status)}
							quiet
							tone={row.status === 'Submitted' ? 'success' : 'neutral'}
						/>
					{:else}{row[key]}{/if}
				{/snippet}
			</Table>
		</div>
	{:else}<EmptyState
			title={teams.length ? 'No matching teams' : 'No teams to assign yet'}
		/>{/if}
	{#snippet side()}
		<FormDesktopFacts
			facts={[
				...assigned,
				{
					label: 'Unassigned',
					value: count + (count === 1 ? ' target' : ' targets'),
				},
			]}
		/>
		{#if onmanage}<Button variant="secondary" onclick={onmanage}
				>Manage assignments</Button
			>{/if}
		{#if editable && available.some((name) => !scouters.includes(name))}
			<Select
				label="Add scouter"
				items={available
					.filter((name) => !scouters.includes(name))
					.map((value) => ({ value, label: value }))}
				bind:value={
					() => null,
					(name) => {
						if (name) onadd(name);
					}
				}
			/>
		{/if}
		{#if onauto}<Button variant="secondary" onclick={onauto}>Auto-assign</Button
			>{/if}
	{/snippet}
</FormDesktopSplit>

<style>
	.toolbar {
		display: flex;
		align-items: end;
		gap: 8px;
		margin-bottom: 16px;
	}
	.toolbar :global(.mg2-search) {
		width: min(300px, 65%);
	}
	.toolbar :global(.mg2-combo) {
		min-width: 125px;
	}
	.toolbar :global(.mg2-combo label),
	.assignment-table :global(.mg2-combo label) {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
