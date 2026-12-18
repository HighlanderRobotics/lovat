<script lang="ts">
	import {
		Badge,
		Button,
		SearchField,
		Select,
		Table,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { FormResponse } from '#lib/features/forms/domain.ts';
	import FormDesktopFacts from './FormDesktopFacts.svelte';
	import FormDesktopSplit from './FormDesktopSplit.svelte';
	let {
		formName,
		target,
		responses,
		describe,
		query = $bindable(''),
		onopen,
	}: {
		formName: string;
		target: string;
		responses: FormResponse[];
		describe: (response: FormResponse) => string;
		query?: string;
		onopen: (id: string) => void;
	} = $props();
	let scouter = $state<string | null>('');
	const scouters = $derived(
		[...new Set(responses.map((r) => r.scouter))].sort(),
	);
	const displayed = $derived(
		responses.filter((r) => !scouter || r.scouter === scouter),
	);
	const rows = $derived(
		displayed.map((r) => ({
			id: r.id,
			target: describe(r),
			scouter: r.scouter,
			received: new Date(r.receivedAt).toLocaleString(undefined, {
				dateStyle: 'short',
				timeStyle: 'short',
			}),
			status: r.voided ? 'Voided' : 'Submitted',
		})),
	);
	const columns = [
		{ key: 'target', label: 'Target' },
		{ key: 'scouter', label: 'Scouter' },
		{ key: 'received', label: 'Received' },
		{ key: 'status', label: 'Status' },
	];
</script>

<div class="toolbar" aria-label="Response filters">
	<SearchField
		label="Search responses"
		placeholder="Search responses"
		bind:value={query}
	/>
	<Select
		label="Filter by scouter"
		items={[
			{ value: '', label: 'All scouters' },
			...scouters.map((value) => ({ value, label: value })),
		]}
		bind:value={scouter}
	/>
</div>
<FormDesktopSplit title="Submitted responses" sideTitle="Response context">
	{#if rows.length}
		<Table caption="Submitted responses" {columns} {rows}>
			{#snippet cell(row, key)}
				{#if key === 'target'}
					<Button variant="tertiary" onclick={() => onopen(String(row.id))}
						>{row.target}</Button
					>
				{:else if key === 'status'}
					<Badge
						label={String(row.status)}
						tone={row.status === 'Voided' ? 'neutral' : 'success'}
						quiet
					/>
				{:else}{row[key]}{/if}
			{/snippet}
		</Table>
	{:else}<EmptyState title="No responses" />{/if}
	{#snippet side()}<FormDesktopFacts
			facts={[
				{ label: 'Form', value: formName },
				{ label: 'Target', value: target },
			]}
		/>{/snippet}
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
		margin: 0;
	}
	.toolbar :global(.mg2-combo) {
		min-width: 134px;
	}
	.toolbar :global(.mg2-combo label) {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
