<script lang="ts">
	import { Badge, Button, Table } from '@highlanderrobotics/magnolia-svelte/v2';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import FormDesktopSplit from '#lib/features/forms/desktop/FormDesktopSplit.svelte';
	import FormDesktopFacts from '#lib/features/forms/desktop/FormDesktopFacts.svelte';
	import type { FormShift } from '#lib/features/forms/domain.ts';
	let {
		shifts,
		scouters,
		alliance,
		editable,
		onedit,
		onadd,
		onduplicate,
		onremove,
	}: {
		shifts: FormShift[];
		scouters: string[];
		alliance: boolean;
		editable: boolean;
		onedit: (id: string) => void;
		onadd: () => void;
		onduplicate: (id: string) => void;
		onremove: (id: string) => void;
	} = $props();
	const stations = $derived(
		alliance ? ['blue', 'red'] : ['B1', 'B2', 'B3', 'R1', 'R2', 'R3'],
	);
	const columns = $derived([
		{ key: 'name', label: 'Shift' },
		{ key: 'start', label: 'Start' },
		{ key: 'end', label: 'End' },
		{ key: 'scouters', label: 'Scouters' },
		{ key: 'status', label: 'Status' },
		...(editable ? [{ key: 'actions', label: 'Actions' }] : []),
	]);
	const label = (shift: FormShift, match: number) =>
		(shift.level === 'qualification' ? 'Q' : 'E') + match;
	const ordered = $derived(
		[...shifts].sort(
			(a, b) =>
				Number(a.level === 'elimination') - Number(b.level === 'elimination') ||
				a.start - b.start ||
				a.id.localeCompare(b.id),
		),
	);
	const rows = $derived(
		ordered.map((shift) => {
			const unique = new Set(stations.flatMap((key) => shift.slots[key] ?? []));
			const missing = stations.filter(
				(key) => !shift.slots[key]?.length,
			).length;
			return {
				id: shift.id,
				name:
					shift.name ||
					label(shift, shift.start) + '–' + label(shift, shift.end),
				start: label(shift, shift.start),
				end: label(shift, shift.end),
				scouters: unique.size,
				status: missing ? missing + ' open' : 'Ready',
			};
		}),
	);
	const assigned = $derived(
		scouters.map((name) => ({
			label: name,
			value:
				shifts.reduce(
					(total, shift) =>
						total +
						stations.filter((key) => shift.slots[key]?.includes(name)).length,
					0,
				) + ' assigned',
		})),
	);
</script>

<FormDesktopSplit title="Shift schedule" sideTitle="Ready to assign">
	{#if rows.length}
		<Table caption="Shift schedule" {columns} {rows}>
			{#snippet cell(row, key)}
				{#if key === 'name' && editable}
					<Button variant="tertiary" onclick={() => onedit(String(row.id))}
						>{row.name}</Button
					>
				{:else if key === 'actions'}
					<div class="shift-actions">
						<Button
							variant="tertiary"
							onclick={() => onduplicate(String(row.id))}>Duplicate</Button
						>
						<Button variant="tertiary" onclick={() => onremove(String(row.id))}
							>Remove</Button
						>
					</div>
				{:else if key === 'status'}
					<Badge
						label={String(row.status)}
						quiet
						tone={row.status === 'Ready' ? 'success' : 'neutral'}
					/>
				{:else}{row[key]}{/if}
			{/snippet}
		</Table>
	{:else}<EmptyState title="No shifts yet" />{/if}
	{#snippet side()}
		<FormDesktopFacts facts={assigned} />
		{#if editable}<Button variant="secondary" onclick={onadd}>Add shift</Button
			>{/if}
	{/snippet}
</FormDesktopSplit>

<style>
	.shift-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
	}
</style>
