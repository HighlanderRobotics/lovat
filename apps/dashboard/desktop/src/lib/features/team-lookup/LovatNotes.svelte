<script lang="ts">
	import {
		Button,
		IconButton,
		TextArea,
		SearchField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import type { Report } from '#lib/features/team-lookup/model.ts';

	let {
		reports,
		desktop = false,
		sourceLabel,
		edits,
		onedit,
		reportHref,
		onreport,
	}: {
		reports: readonly Report[];
		desktop?: boolean;
		sourceLabel: string;
		edits: Record<string, string>;
		onedit: (id: string, text: string) => void;
		reportHref: (id: string) => string;
		onreport: (event: MouseEvent, id: string) => void;
	} = $props();

	let query = $state('');
	const groups = $derived.by(() => {
		const events = new Map<string, Report[]>();
		for (const report of reports) {
			if (!(edits[report.id] ?? report.note)?.trim()) continue;
			if (
				desktop &&
				query.trim() &&
				![
					edits[report.id] ?? report.note ?? '',
					report.scouter ?? '',
					report.match ?? '',
				].some((value) =>
					value.toLowerCase().includes(query.trim().toLowerCase()),
				)
			)
				continue;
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

{#if desktop}<div class="desktop-notes-heading">
		<div>
			<h3>Scouting notes</h3>
			<p>{groups.reduce((sum, [, rows]) => sum + rows.length, 0)} notes</p>
		</div>
		<div class="search">
			<SearchField
				label="Search notes"
				placeholder="Search notes"
				bind:value={query}
			/>
		</div>
	</div>{/if}
{#each groups as [label, group] (label)}
	<section aria-label={label} class:desktop>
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
	<p>
		{desktop && query.trim()
			? 'No matching notes.'
			: 'No Lovat notes recorded for this source.'}
	</p>
{/each}

<style>
	.desktop-notes-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		margin-bottom: 4px;
	}
	.desktop-notes-heading h3 {
		font:
			500 18px/24px Roboto,
			sans-serif;
		margin: 0;
	}
	.desktop-notes-heading p {
		font-size: 12px;
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
		margin: 3px 0;
	}
	.search {
		width: 260px;
		max-width: 100%;
	}
	section.desktop {
		gap: 0;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		overflow: hidden;
		background: var(--mg-surface, #262626);
	}
	section.desktop h3 {
		padding: 12px 14px;
		margin: 0;
	}
	section.desktop h3 button {
		font-size: 16px;
	}
	section.desktop article {
		border: 0;
		border-top: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 0;
		background: none;
	}
	section.desktop a {
		padding: 12px 14px;
	}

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
