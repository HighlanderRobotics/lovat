<script lang="ts">
	import {
		Button,
		IconButton,
		TextArea,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import type { Report } from '#lib/features/team-lookup/model.ts';

	let {
		reports,
		sourceLabel,
		edits,
		onedit,
		reportHref,
		onreport,
	}: {
		reports: readonly Report[];
		sourceLabel: string;
		edits: Record<string, string>;
		onedit: (id: string, text: string) => void;
		reportHref: (id: string) => string;
		onreport: (event: MouseEvent, id: string) => void;
	} = $props();

	const groups = $derived.by(() => {
		const events = new Map<string, Report[]>();
		for (const report of reports) {
			if (!(edits[report.id] ?? report.note)?.trim()) continue;
			const label = report.event ?? sourceLabel;
			const group = events.get(label);
			if (group) group.push(report);
			else events.set(label, [report]);
		}
		return [...events];
	});

	let collapsed = $state<Record<string, boolean>>({});
	let editing = $state<string>();
	let draft = $state('');

	function startEdit(report: Report) {
		draft = edits[report.id] ?? report.note ?? '';
		editing = report.id;
	}
</script>

{#each groups as [label, group] (label)}
	<section aria-label={label}>
		<h3>
			<button
				type="button"
				aria-expanded={!collapsed[label]}
				onclick={() => (collapsed[label] = !collapsed[label])}
			>
				{label}<img src="/design-assets/ee233.svg" alt="" />
			</button>
		</h3>
		{#if !collapsed[label]}
			{#each group as report (report.id)}
				<article>
					{#if editing === report.id}
						<div class="edit">
							<TextArea label="Edit note" bind:value={draft} />
							<div class="actions">
								<Button variant="tertiary" onclick={() => (editing = undefined)}
									>Cancel</Button
								>
								<Button
									disabled={!draft.trim()}
									onclick={() => {
										onedit(report.id, draft.trim());
										editing = undefined;
									}}>Save</Button
								>
							</div>
						</div>
					{:else}
						<a
							href={reportHref(report.id)}
							onclick={(event) => onreport(event, report.id)}
						>
							<span>{edits[report.id] ?? report.note}</span>
							<small
								>{report.scouter}{report.match
									? ' · ' + report.match
									: ''}</small
							>
						</a>
						{#if report.canEditNote}
							<IconButton
								variant="tertiary"
								label="Edit note"
								onclick={() => startEdit(report)}
							>
								{#snippet icon()}<img
										src="/design-assets/9ce61.svg"
										alt=""
									/>{/snippet}
							</IconButton>
						{/if}
					{/if}
				</article>
			{/each}
		{/if}
	</section>
{:else}
	<p>No Lovat notes recorded for this source.</p>
{/each}

<style>
	section {
		display: grid;
		gap: 8px;
	}
	section + section {
		margin-top: 6px;
	}
	h3 {
		margin: 0 0 4px;
	}
	h3 button {
		display: flex;
		align-items: center;
		gap: 6px;
		background: transparent;
		color: inherit;
		padding: 0;
		font:
			500 20px/26px Heebo,
			sans-serif;
		text-align: start;
	}
	h3 button[aria-expanded='false'] img {
		transform: rotate(90deg);
	}
	article {
		display: flex;
		align-items: start;
		border: 1px solid #424242;
		border-radius: 7px;
		background: #262626;
	}
	a {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 4px;
		color: inherit;
		text-decoration: none;
		padding: 10px 12px;
		line-height: 20px;
	}
	a span {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	small {
		color: #b7b7b7;
		font-size: 13px;
	}
	article :global(.mg2-icon-button) {
		flex: none;
		margin: 2px 3px 0 0;
	}
	.edit {
		width: 100%;
		padding: 10px 12px;
	}
	.actions {
		display: flex;
		justify-content: end;
		gap: 8px;
		margin-top: 8px;
	}
</style>
