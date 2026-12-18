<script lang="ts">
	import {
		Badge,
		Button,
		Icon,
		SearchField,
		Select,
		Table,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { FormDefinition } from '#lib/features/forms/domain.ts';
	import FormDesktopSplit from './FormDesktopSplit.svelte';
	let {
		forms,
		query = $bindable(''),
		onopen,
	}: {
		forms: FormDefinition[];
		query?: string;
		onopen: (id: string) => void;
	} = $props();
	let filter = $state<string | null>('all');
	const columns = [
		{ key: 'name', label: 'Form' },
		{ key: 'target', label: 'Target' },
		{ key: 'questions', label: 'Questions' },
		{ key: 'responses', label: 'Responses' },
		{ key: 'status', label: 'Status' },
	];
	const rows = $derived(
		forms
			.filter((form) => filter === 'all' || !filter || form.target === filter)
			.map((form) => ({
				id: form.id,
				name: form.name,
				target: form.target[0]!.toUpperCase() + form.target.slice(1),
				questions: form.questions.length,
				responses: form.responses.filter((r) => !r.voided).length,
				status: form.acceptResponses
					? 'Active'
					: form.committed
						? 'Paused'
						: 'Draft',
			})),
	);
</script>

<div class="toolbar" aria-label="Form filters">
	<SearchField
		label="Search forms"
		placeholder="Search forms"
		bind:value={query}
	/>
	<Select
		label="Form target"
		items={[
			{ value: 'all', label: 'All forms' },
			{ value: 'team', label: 'Team' },
			{ value: 'match', label: 'Match' },
			{ value: 'alliance', label: 'Alliance' },
		]}
		bind:value={filter}
	/>
</div>
<FormDesktopSplit title="Workspace forms">
	{#if rows.length}
		<Table caption="Workspace forms" {columns} {rows}>
			{#snippet cell(row, key)}
				{#if key === 'name'}
					<Button
						variant="tertiary"
						class="open-form"
						onclick={() => onopen(String(row.id))}
					>
						<Icon name="clipboard-list" size={16} />{row.name}
					</Button>
				{:else if key === 'status'}
					<Badge
						label={String(row.status)}
						tone={row.status === 'Active'
							? 'success'
							: row.status === 'Draft'
								? 'warning'
								: 'neutral'}
						quiet
					/>
				{:else}{row[key]}{/if}
			{/snippet}
		</Table>
	{:else}<EmptyState
			title={query || filter !== 'all' ? 'No matching forms' : 'No forms yet'}
		/>{/if}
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
		min-width: 120px;
	}
	.toolbar :global(.mg2-combo label) {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	:global(.open-form) {
		max-width: 100%;
		text-align: start;
		white-space: normal;
	}
</style>
