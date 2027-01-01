<script lang="ts">
	import type { AutoPath } from '#lib/models/autoPath.ts';
	import { locationCounts, playbackFrame, zoneName } from './model.ts';
	let {
		paths,
		path,
		index,
		mode,
	}: {
		paths: readonly AutoPath[];
		path: AutoPath | undefined;
		index: number;
		mode: 'path' | 'heatmap';
	} = $props();
	const counts = $derived(locationCounts(paths));
	const maximum = $derived(Math.max(1, ...counts.map((entry) => entry.groups)));
	const frame = $derived(playbackFrame(path?.timeline ?? [], index));
</script>

<div
	class="field"
	aria-label={mode === 'path'
		? 'Mapped auto event locations'
		: 'Mapped auto area frequency'}
	role="img"
>
	<img src="/images/auto_background.png" alt="" />
	{#if mode === 'heatmap'}
		{#each counts as row (row.location)}
			<div
				class="zone"
				style:left={row.position.x + '%'}
				style:top={row.position.y + '%'}
				style:--strength={String(row.groups / maximum)}
				title={zoneName(row.location) + ': ' + row.groups + ' groups'}
			>
				{row.groups}
			</div>
		{/each}
	{:else}
		{#each frame.visited as row (row.location)}
			<span
				class="pin"
				style:left={row.position.x + '%'}
				style:top={row.position.y + '%'}
				title={zoneName(row.location) + ': ' + row.count + ' events'}
				>{row.count}</span
			>
		{/each}
		{#if frame.position}
			<span
				class="current"
				style:left={frame.position.x + '%'}
				style:top={frame.position.y + '%'}
				aria-hidden="true"
			></span>
		{/if}
	{/if}
</div>
{#if mode === 'heatmap'}
	<p class="hint">
		Intensity shows the number of returned representative groups containing each
		mapped area. Not occupancy time or a tracked route.
	</p>
	{#if counts.length}<div class="legend">
			{#each counts as row (row.location)}
				<span>{zoneName(row.location)} <strong>{row.groups}</strong></span>
			{/each}
		</div>{:else}<p class="hint">No mapped locations available.</p>{/if}
{:else}
	<p class="hint">
		Schematic zones only. Pins show observed event locations; no estimated
		positions between events.
	</p>
{/if}

<style>
	.field {
		position: relative;
		width: 100%;
		max-width: 420px;
		margin-inline: auto;
		aspect-ratio: 489/491;
		border-radius: 8px;
		overflow: hidden;
	}
	.field img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.zone,
	.pin,
	.current {
		position: absolute;
		transform: translate(-50%, -50%);
		display: grid;
		place-items: center;
		border-radius: 50%;
		font:
			600 13px/1 Roboto,
			sans-serif;
	}
	.zone {
		width: clamp(21px, 3vw, 37px);
		aspect-ratio: 1;
		background: color-mix(
			in srgb,
			#825dda calc(45% + var(--strength) * 55%),
			#242424
		);
		outline: 2px solid #dcc8ff;
		color: #fff;
		box-shadow: 0 0 10px #0008;
	}
	.pin {
		width: 23px;
		height: 23px;
		background: #674ab5;
		border: 1px solid #e0cfff;
		color: white;
		font-size: 11px;
	}
	.current {
		width: 33px;
		height: 33px;
		border: 3px solid #f5f0ff;
		box-shadow: 0 0 0 2px #422d7e;
		pointer-events: none;
	}
	.hint {
		font-size: 12px;
		color: var(--mg-fg-secondary, #b7b7b7);
		line-height: 1.45;
		margin: 6px 0 0;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
		margin-top: 8px;
	}
	.legend span {
		border: 1px solid var(--mg-line-subtle, #414141);
		border-radius: 6px;
		padding: 4px 6px;
		font-size: 11px;
	}
	.legend strong {
		color: #d6c2ff;
		margin-inline-start: 3px;
	}
</style>
