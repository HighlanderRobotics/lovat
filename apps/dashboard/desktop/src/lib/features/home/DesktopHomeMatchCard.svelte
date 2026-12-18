<script lang="ts">
	import type { MatchSummary } from '#lib/data/model.ts';
	import type { DesktopMatchSlot } from './model.ts';
	import {
		bonusNames,
		matchScoreboard,
	} from '#lib/features/reports/matchScoreboard.ts';

	let {
		slot,
		eventId,
		followedTeam,
		names,
		estimate,
		onmatch,
		onteam,
	}: {
		slot: DesktopMatchSlot;
		eventId: string;
		followedTeam: number | null;
		names: Map<number, string>;
		estimate?: { red: number | null; blue: number | null };
		onmatch: (match: MatchSummary, completed: boolean) => void;
		onteam: (number: number) => void;
	} = $props();
	const match = $derived(slot.match);
	const title = $derived(
		match.label.startsWith('Q')
			? `Qualification ${match.number}`
			: match.label.startsWith('E')
				? `Elimination ${match.number}`
				: match.label,
	);
	const marker = $derived(
		{
			last: 'Last match',
			current: 'Current match',
			next: 'Next match',
			followed: `Next for ${followedTeam ?? 'your team'}`,
		}[slot.kind],
	);
	const result = $derived(
		slot.kind === 'last'
			? matchScoreboard(eventId, {
					...match,
					level:
						'level' in match
							? (
									match as MatchSummary & {
										level: 'qualification' | 'elimination';
									}
								).level
							: match.label.startsWith('Q')
								? 'qualification'
								: 'elimination',
				})
			: undefined,
	);
	const actualRed = $derived(result?.red.score ?? null);
	const actualBlue = $derived(result?.blue.score ?? null);
	const winner = $derived(
		actualRed != null && actualBlue != null && actualRed !== actualBlue
			? actualRed > actualBlue
				? 'red'
				: 'blue'
			: null,
	);
	function points(score: number | null | undefined) {
		return typeof score === 'number' && Number.isFinite(score) && score >= 0
			? Math.round(score)
			: '—';
	}
</script>

<article aria-label={`${title}, ${marker}`} data-match-slot={slot.kind}>
	<button
		class="match-header"
		type="button"
		onclick={() => onmatch(match, slot.kind === 'last')}
		aria-label={`Open ${title} match page`}
	>
		<strong {title}>{title}</strong>
		<span class="marker" class:current={slot.kind === 'current'}>
			{#if slot.kind === 'current'}<img
					src="/design-assets/desktop-event/live.svg"
					alt=""
				/>{/if}
			{marker}
		</span>
		<img
			class="chevron"
			src="/design-assets/desktop-event/match-arrow.svg"
			alt=""
		/>
	</button>
	{#each ['blue', 'red'] as const as color (color)}
		{@const official = color === 'red' ? actualRed : actualBlue}
		{@const predicted =
			slot.kind !== 'last' && typeof estimate?.[color] === 'number'}
		<div
			class={`alliance ${color}`}
			class:winner={winner === color}
			class:loser={winner != null && winner !== color}
			aria-label={`${color} alliance`}
		>
			<div class="teams">
				{#each match[color] as team (team)}
					<button
						type="button"
						class:followed={team === followedTeam}
						aria-label={`Open team ${team} ${names.get(team) ?? ''}`}
						onclick={() => onteam(team)}
					>
						<b>{team}</b><small title={names.get(team)}
							>{names.get(team) ?? '—'}</small
						>
					</button>
				{/each}
			</div>
			<div
				class="points"
				aria-label={`${predicted ? 'Predicted' : 'Final'} ${color} score`}
			>
				<strong
					>{points(official ?? (predicted ? estimate?.[color] : null))}</strong
				>
				{#if predicted}<small>Predicted</small>{/if}
				{#if result?.[color].bonuses?.length}
					<div class="bonuses" aria-label={`${color} ranking bonuses`}>
						{#each result[color].bonuses ?? [] as earned, index (index)}
							<span
								class:earned
								role="img"
								aria-label={`${bonusNames[index]}: ${earned ? 'earned' : 'not earned'}`}
								>{earned ? '✓' : ''}</span
							>
						{/each}
					</div>
				{/if}
			</div>
		</div>
	{/each}
</article>

<style>
	article {
		min-width: 0;
		overflow: hidden;
		border-radius: var(--mg-radius-sm, 7px);
		display: flex;
		flex-direction: column;
		background: var(--mg-surface, #292929);
	}
	button {
		color: inherit;
		background: transparent;
		text-align: start;
	}
	.match-header {
		min-height: 42px;
		padding: 6px 10px;
		display: flex;
		align-items: center;
		gap: 6px;
	}
	.match-header strong {
		font:
			500 14px/20px Roboto,
			sans-serif;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.marker {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 3px;
		padding: 3px 4px;
		border-radius: 4px;
		background: #ffffff19;
		font:
			500 10px/14px Roboto,
			sans-serif;
		text-transform: uppercase;
	}
	.marker.current {
		color: #ffd0cd;
		background: #793f3e66;
	}
	.chevron {
		flex: none;
		margin-inline-start: auto;
	}
	.alliance {
		min-height: 42px;
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(44px, max-content);
		align-items: stretch;
	}
	.blue {
		--alliance: #364077;
		background: var(--alliance);
	}
	.red {
		--alliance: #793f3e;
		background: var(--alliance);
	}
	.alliance.winner .points {
		background: #ffffff14;
	}
	.alliance.loser {
		background: color-mix(in srgb, var(--alliance) 90%, #000);
	}
	.teams {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
	.teams button {
		min-width: 0;
		height: 42px;
		padding: 2px 6px;
		display: grid;
		align-content: center;
	}
	.teams button b {
		font:
			500 16px/21px Heebo,
			sans-serif;
	}
	.teams button small {
		font:
			400 10px/13px Roboto,
			sans-serif;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.followed b {
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	.points {
		display: grid;
		justify-items: center;
		align-content: center;
		padding-inline: 4px;
		border-inline-start: 1px solid #ffffff22;
		min-width: 44px;
		font-variant-numeric: tabular-nums;
	}
	.points strong {
		font:
			500 18px/22px Heebo,
			sans-serif;
	}
	.points small {
		font:
			400 9px/10px Roboto,
			sans-serif;
	}
	button:hover {
		background: #ffffff10;
	}
	button:focus-visible {
		outline: 2px solid var(--mg-primary, #b59aff);
		outline-offset: -2px;
	}
	.bonuses {
		display: flex;
		gap: 1px;
	}
	.bonuses span {
		box-sizing: border-box;
		display: grid;
		place-items: center;
		width: 8px;
		height: 8px;
		border: 1px solid #fffd;
		border-radius: 50%;
		font:
			700 6px/1 Roboto,
			sans-serif;
	}
	.bonuses .earned {
		background: #fffd;
		color: #202020;
	}
</style>
