<script lang="ts">
	import type { MatchCardForecast } from './matchForecast.ts';
	import type { ScheduledMatch, TeamSummary } from '#lib/data/model.ts';
	import MatchAlliances from './MatchAlliances.svelte';

	let {
		match,
		eventId,
		teams,
		selectedTeam,
		prediction,
		ownNext = false,
		onopen,
		onteam,
	}: {
		match: ScheduledMatch;
		eventId: string;
		teams?: readonly TeamSummary[];
		selectedTeam?: number;
		prediction?: MatchCardForecast;
		ownNext?: boolean;
		onopen: () => void;
		onteam: (team: number) => void;
	} = $props();

	const title = $derived(
		`${match.level === 'qualification' ? 'Qualification' : 'Elimination'} ${match.number}`,
	);
	const status = $derived(
		match.phase === 'completed'
			? 'FINAL'
			: match.phase === 'in-progress'
				? 'LIVE'
				: ownNext && selectedTeam
					? `NEXT FOR ${selectedTeam}`
					: 'SCHEDULED',
	);
	const time = $derived(
		match.startTime == null
			? ''
			: new Intl.DateTimeFormat(undefined, {
					hour: 'numeric',
					minute: '2-digit',
				}).format(new Date(match.startTime * 1000)),
	);
</script>

<div
	class="desktop-match-row"
	class:live={status === 'LIVE'}
	data-desktop-match-row
>
	<div class="metadata">
		<button
			class="match-title"
			type="button"
			aria-label={`${title}, ${status.toLowerCase()}`}
			onclick={onopen}>{title}</button
		>
		<span class="secondary"
			><span class="badge" class:live={status === 'LIVE'}>{status}</span
			>{#if time}<small title={time}>{time}</small>{/if}</span
		>
	</div>
	<MatchAlliances
		{match}
		{eventId}
		{teams}
		{selectedTeam}
		{prediction}
		emphasizeWinner={false}
		{onteam}
	/>
	<button
		class="chevron"
		type="button"
		aria-label={`Open ${title}`}
		onclick={onopen}
	>
		<img
			src="/design-assets/match-schedule/chevron-right.svg"
			width="16"
			height="16"
			alt=""
		/>
	</button>
</div>

<style>
	.desktop-match-row {
		--match-team-number-size: 16px;
		--match-team-name-size: 11px;
		--match-score-size: 20px;
		display: grid;
		grid-template-columns: clamp(144px, 14%, 172px) minmax(0, 1fr) 24px;
		align-items: center;
		gap: 8px;
		padding: 8px 10px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 12px;
		background: var(--mg-surface, #262626);
	}
	.metadata {
		display: grid;
		min-width: 0;
		gap: 3px;
	}
	.match-title,
	.chevron {
		background: transparent;
		color: inherit;
		padding: 0;
	}
	.match-title {
		text-align: start;
		font:
			500 14px/20px Heebo,
			sans-serif;
	}
	.secondary {
		display: flex;
		min-width: 0;
		align-items: center;
		gap: 4px;
	}
	.secondary small {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		font:
			400 11px/14px Roboto,
			sans-serif;
		color: var(--mg-fg-secondary, #b7b7b7);
		white-space: nowrap;
	}
	.badge {
		flex: none;
		padding: 2px 6px;
		border-radius: 4px;
		background: var(--mg-selected, #ffffff19);
		color: var(--mg-fg-secondary, #b7b7b7);
		font:
			500 10px/13px Roboto,
			sans-serif;
		white-space: nowrap;
	}
	.badge.live {
		background: #993d42;
		color: #fff;
	}
	.chevron {
		display: grid;
		width: 24px;
		height: 32px;
		align-items: center;
		justify-content: center;
	}
</style>
