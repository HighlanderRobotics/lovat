<script lang="ts">
	import Glyph from '#lib/components/Glyph.svelte';
	import { Button } from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import type { DashboardSession } from '#lib/app/session.svelte.ts';
	import type { MatchSummary } from '#lib/data/model.ts';
	import { notesQuery, type Note } from '#lib/api/endpoints.ts';
	import type { FormDefinition } from '#lib/features/forms/domain.ts';
	import { readWorkspaceForms } from '#lib/features/team-lookup/workspaceForms.ts';
	import { localEventPartition } from '#lib/features/scouting/watch-groups/model.ts';
	import {
		allianceFor,
		partnerHistory,
		priorNotes,
		workspacePitForms,
	} from './model.ts';

	let {
		session,
		match,
		onlookup,
		onreport,
	}: {
		session: DashboardSession;
		match: MatchSummary;
		onlookup: (team: number) => void;
		onreport?: (report: string, team: number) => void;
	} = $props();
	const event = $derived(session.event?.id);
	const scope = $derived(
		localEventPartition(session.data.kind, session.user, event),
	);
	const own = $derived(session.user?.team);
	const partners = $derived(
		own ? allianceFor(match, own).filter((team) => team !== own) : [],
	);
	const names = $derived(
		new Map((session.roster ?? []).map((team) => [team.number, team.name])),
	);
	const schedule = $derived(session.schedule);
	let loading = $state(false);
	let retry = $state(0);
	let notes = $state<Record<number, Note[] | null>>({});
	let forms = $state<FormDefinition[] | null>(null);
	let loaded = $state('');
	const key = $derived(
		JSON.stringify([
			scope,
			match.key,
			partners,
			session.dataRevision,
			session.sources,
			retry,
		]),
	);
	$effect(() => {
		const current = key;
		let disposed = false;
		untrack(() => {
			loaded = '';
			notes = {};
			forms = null;
			if (!scope || session.data.kind !== 'api' || !partners.length) {
				loading = false;
				return;
			}
			loading = true;
			const selected = [...partners];
			void Promise.all([
				Promise.all(
					selected.map(
						async (team) =>
							[
								team,
								await notesQuery(team)
									.fn()
									.catch(() => null),
							] as const,
					),
				),
				readWorkspaceForms().catch(() => null),
			])
				.then(([noteRows, result]) => {
					if (disposed || key !== current) return;
					notes = Object.fromEntries(noteRows);
					forms = result;
					loaded = current;
				})
				.finally(() => {
					if (!disposed && key === current) loading = false;
				});
		});
		return () => {
			disposed = true;
		};
	});
	const available = $derived(loaded === key);
</script>

<section class="readiness" aria-label="Alliance partner readiness">
	<div class="heading">
		<div>
			<h2>Partner readiness</h2>
			<small>{match.label} · evidence before this match</small>
		</div>
		{#if session.data.kind === 'api' && partners.length}<Button
				variant="secondary"
				disabled={loading}
				onclick={() => retry++}>Refresh evidence</Button
			>{/if}
	</div>
	{#if !partners.length}
		<p>No alliance partners identified for your team in this match.</p>
	{:else}
		<div class="partner-grid">
			{#each partners as team (team)}
				{@const history = event && partnerHistory(schedule, event, match, team)}
				{@const evidence =
					available && notes[team] && event
						? priorNotes(notes[team]!, schedule, event, match, team)
						: []}
				{@const pitfalls = evidence.filter(
					(note) => note.type === 'breakDescription',
				)}
				{@const pit =
					available && forms ? workspacePitForms(forms, team, event) : null}
				<article>
					<button class="partner-link" onclick={() => onlookup(team)}
						><b>{team}</b>
						{names.get(team) ?? 'Team'}
						<span aria-hidden="true"
							><Glyph name="chevron_right" size={18} /></span
						></button
					>
					<dl>
						<div>
							<dt>Prior match coverage</dt>
							<dd>
								{history
									? history.scouted + '/' + history.matches
									: 'Unavailable'}
							</dd>
						</div>
						<div>
							<dt>Latest prior match</dt>
							<dd>{history && history.latest ? history.latest : '—'}</dd>
						</div>
						<div>
							<dt>Reliability note count</dt>
							<dd>
								{available && notes[team] && history
									? pitfalls.length
									: 'Unavailable'}
							</dd>
						</div>
						<div>
							<dt>Event pit forms</dt>
							<dd>
								{pit
									? pit.filter((form) => form.responses > 0).length +
										'/' +
										pit.length
									: 'Unavailable'}
							</dd>
						</div>
					</dl>
					{#if session.data.kind === 'mock'}
						<p>Demo schedule only; no live notes or forms requested.</p>
					{:else if loading}
						<p role="status">Loading authorized evidence…</p>
					{:else}
						{#if !available || notes[team] === null}
							<p>Scouting note data unavailable for the selected sources.</p>
						{:else if !evidence.length}
							<p>
								No matching prior-event notes in the selected sources. This does
								not establish readiness.
							</p>
						{:else}
							<details open>
								<summary>Prior scouting notes ({evidence.length})</summary>
								{#each [...evidence]
									.sort((a, b) => Number(b.type === 'breakDescription') - Number(a.type === 'breakDescription') || b.matchIdentity.number - a.matchIdentity.number)
									.slice(0, 6) as note}
									<div class="evidence">
										<b
											>{note.matchIdentity.getShortLocalizedDescription()} · {note.type ===
											'breakDescription'
												? 'Reliability'
												: 'Observation'}</b
										>
										<p>{note.body}</p>
										{#if onreport && note.uuid}<Button
												variant="tertiary"
												onclick={() => onreport!(note.uuid!, team)}
												>View report</Button
											>{/if}
									</div>
								{/each}
							</details>
						{/if}
						{#if pit?.length}
							<details>
								<summary>Pit forms at this event</summary>
								{#each pit as form (form.id)}
									<div class="pit-row">
										<span>{form.name}</span><b>{form.responses} responses</b>
									</div>
								{/each}
							</details>
							<p class="hint">
								Pit observations are event-scoped, not proof of readiness before
								this match. Older responses without an event are not counted.
							</p>
						{:else if available && forms}<p class="hint">
								No committed team-target forms in the workspace.
							</p>{/if}
					{/if}
				</article>
			{/each}
		</div>
	{/if}
	<p class="hint">
		Coverage and observations are evidence, not a robot readiness guarantee.
		Missing information is not a failure.
	</p>
</section>

<style>
	.readiness {
		display: grid;
		gap: 10px;
	}
	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}
	.heading h2 {
		margin: 0;
		font-size: 19px;
	}
	.hint,
	p,
	small {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 12px;
		margin: 4px 0;
	}
	.partner-grid {
		display: grid;
		gap: 10px;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 245px), 1fr));
	}
	article {
		display: grid;
		align-content: start;
		gap: 9px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		padding: 12px;
	}
	.partner-link {
		display: flex;
		align-items: center;
		gap: 7px;
		background: transparent;
		color: inherit;
		text-align: start;
		padding: 0;
	}
	.partner-link span {
		margin-inline-start: auto;
		font-size: 20px;
	}
	dl {
		margin: 0;
		display: grid;
		gap: 6px;
	}
	dl div,
	.pit-row {
		display: flex;
		justify-content: space-between;
		align-items: start;
		gap: 12px;
	}
	dt {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 12px;
	}
	dd,
	.pit-row b {
		margin: 0;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	details {
		border-top: 1px solid var(--mg-line-subtle, #424242);
		padding-top: 8px;
		font-size: 12px;
	}
	summary {
		cursor: pointer;
		font-weight: 500;
	}
	.evidence {
		padding: 8px 0;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
	}
	.evidence p {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.pit-row {
		margin: 8px 0;
	}
</style>
