<script lang="ts">
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { ScheduledMatch } from '#lib/data/model.ts';
	import Glyph from '#lib/components/Icon.svelte';
	import { untrack } from 'svelte';
	let {
		session,
		team,
		onview,
		onaction,
	}: {
		session: FeaturePageProps['session'];
		team: number;
		onview: () => void;
		onaction: FeaturePageProps['onaction'];
	} = $props();
	const eventId = $derived(session.event?.id);
	const loaded = $derived(!!eventId && session.schedule?.eventId === eventId);
	const rows = $derived(
		loaded
			? session.schedule!.matches.filter(
					(match) => match.blue.includes(team) || match.red.includes(team),
				)
			: [],
	);
	const recent = $derived(
		rows
			.filter((match) => match.phase === 'completed')
			.slice(-3)
			.reverse(),
	);
	const upcoming = $derived(rows.find((match) => match.phase !== 'completed'));
	let unavailable = $state(false);
	$effect(() => {
		if (!eventId || loaded) return;
		let active = true;
		untrack(() => {
			unavailable = false;
			void session.loadSchedule().catch(() => {
				if (active) unavailable = true;
			});
		});
		return () => {
			active = false;
		};
	});
	function open(match: ScheduledMatch) {
		onaction({
			type: 'navigation.open',
			route: match.phase === 'completed' ? 'match.post.blue' : 'match.pre.blue',
			params: { match: match.key },
		});
	}
	function label(match: ScheduledMatch) {
		return (
			(match.level === 'qualification' ? 'Q' : 'Elimination ') + match.number
		);
	}
</script>

<section aria-label="Team schedule snapshot">
	<header>
		<h3>Match schedule</h3>
		<button onclick={onview}
			>All matches <Glyph name="chevron_right" size={16} /></button
		>
	</header>
	{#if upcoming}<button class="next" onclick={() => open(upcoming)}
			><span>Next match</span><strong>{label(upcoming)}</strong><Glyph
				name="chevron_right"
				size={18}
			/></button
		>{/if}
	{#each recent as match (match.key)}
		{@const ours = match.blue.includes(team)
			? match.scores?.blue.score
			: match.scores?.red.score}
		{@const theirs = match.blue.includes(team)
			? match.scores?.red.score
			: match.scores?.blue.score}
		<button class="row" onclick={() => open(match)}
			><span>{label(match)}</span><strong
				>{ours ?? '—'} – {theirs ?? '—'}</strong
			><Glyph name="chevron_right" size={18} /></button
		>
	{:else}{#if !upcoming}<p>
				{unavailable
					? 'Schedule unavailable'
					: loaded
						? 'No completed matches'
						: 'Loading matches…'}
			</p>{/if}{/each}
</section>

<style>
	section {
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 8px;
		background: var(--mg-surface, #262626);
		padding: 12px 14px;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 8px;
	}
	h3 {
		font:
			500 16px/22px Roboto,
			sans-serif;
		margin: 0;
	}
	button {
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	header button {
		display: flex;
		align-items: center;
		gap: 4px;
		color: var(--mg-primary, #b59aff);
		font-size: 12px;
		padding: 0;
	}
	.row,
	.next {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto 18px;
		align-items: center;
		gap: 10px;
		width: 100%;
		border-top: 1px solid var(--mg-line-subtle, #424242);
		padding: 10px 0;
		text-align: left;
		font-size: 14px;
	}
	.next {
		color: var(--mg-primary, #b59aff);
	}
	strong {
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
	p {
		color: var(--mg-v2-color-fg-secondary, #b7b7b7);
		font-size: 13px;
		margin: 8px 0;
	}
</style>
