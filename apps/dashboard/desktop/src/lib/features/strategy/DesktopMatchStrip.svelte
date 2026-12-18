<script lang="ts">
	import type { MatchSummary } from '#lib/data/model.ts';
	let {
		match,
		names,
		onopen,
	}: {
		match: MatchSummary;
		names: ReadonlyMap<number, string>;
		onopen: () => void;
	} = $props();
	const score = (color: 'blue' | 'red') => match.scores?.[color].score ?? '—';
</script>

<button class="match-strip" onclick={onopen} aria-label={'Open ' + match.label}>
	<span class="match-name"
		><strong>{match.label}</strong><small
			>{match.startTime == null
				? ''
				: new Date(match.startTime * 1000).toLocaleTimeString([], {
						hour: 'numeric',
						minute: '2-digit',
					})}</small
		></span
	>
	{#each ['blue', 'red'] as color (color)}
		<span
			class="side"
			class:red={color === 'red'}
			class:blue={color === 'blue'}
		>
			{#each color === 'blue' ? match.blue : match.red as team (team)}
				<span class="identity"
					><strong>{team}</strong><small>{names.get(team) ?? ''}</small></span
				>
			{/each}
			<span class="score">{score(color as 'blue' | 'red')}</span>
		</span>
	{/each}
	<img src="/design-assets/ee233.svg" width="16" height="16" alt="" />
</button>

<style>
	.match-strip {
		display: grid;
		width: 100%;
		align-items: stretch;
		grid-template-columns: minmax(90px, 130px) repeat(2, minmax(0, 1fr)) 16px;
		gap: 8px;
		padding: 8px 12px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 11px;
		background: var(--mg-surface, #252525);
		color: inherit;
		text-align: start;
	}
	.match-strip:hover {
		background: var(--mg-control-selected, #373737);
	}
	.match-strip img {
		align-self: center;
	}
	.match-name {
		align-self: center;
		min-width: 0;
	}
	.match-name,
	.identity {
		display: grid;
		gap: 2px;
	}
	.side {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
		align-items: center;
		min-width: 0;
		gap: 8px;
		border-radius: 7px;
		padding: 8px;
	}
	.blue {
		background: #364077;
	}
	.red {
		background: #793f3e;
		grid-template-columns: auto repeat(3, minmax(0, 1fr));
		text-align: end;
	}
	.red .score {
		grid-column: 1;
		grid-row: 1;
	}
	small {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: inherit;
	}
	.score {
		font:
			500 21px/26px Heebo,
			sans-serif;
		min-width: 37px;
		text-align: center;
	}
</style>
