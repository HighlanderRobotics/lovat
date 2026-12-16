<script lang="ts">
	import type { Snippet } from 'svelte';

	type Reading = { label: string; color: string; value: number | null };
	type Point = { label: string; readings: Reading[] };
	let {
		label,
		points,
		start,
		end,
		children,
	}: {
		label: string;
		points: Point[];
		/** Start and end of the plotted x axis as fractions of the chart width. */
		start: number;
		end: number;
		children: Snippet<[number]>;
	} = $props();

	let selected = $state<number>();
	const index = $derived(
		Math.max(0, Math.min(points.length - 1, selected ?? points.length - 1)),
	);
	const active = $derived(points[index]);
	const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
	const display = (value: number | null) =>
		value === null ? '—' : format.format(value);
	const valueText = $derived(
		active &&
			[
				active.label,
				...active.readings.map(
					({ label, value }) =>
						`${label}: ${value === null ? 'No data' : display(value)}`,
				),
			].join(', '),
	);
	let pointerId: number | undefined;
	let beforePointer: number | undefined;

	function selectAt(event: PointerEvent) {
		const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
		if (!bounds.width || points.length < 2) {
			selected = 0;
			return;
		}
		const fraction = (event.clientX - bounds.left) / bounds.width;
		selected = Math.max(
			0,
			Math.min(
				points.length - 1,
				Math.round(((fraction - start) / (end - start)) * (points.length - 1)),
			),
		);
	}

	function onkeydown(event: KeyboardEvent) {
		const destinations: Record<string, number> = {
			ArrowLeft: index - 1,
			ArrowDown: index - 1,
			ArrowRight: index + 1,
			ArrowUp: index + 1,
			Home: 0,
			End: points.length - 1,
		};
		const next = destinations[event.key];
		if (next === undefined) return;
		event.preventDefault();
		selected = Math.max(0, Math.min(points.length - 1, next));
	}
</script>

<div
	class="surface"
	role="slider"
	aria-label={label}
	aria-orientation="horizontal"
	aria-valuemin={1}
	aria-valuemax={points.length}
	aria-valuenow={index + 1}
	aria-valuetext={valueText}
	tabindex="0"
	{onkeydown}
	onpointerdown={(event) => {
		if (!event.isPrimary || event.button !== 0 || pointerId !== undefined)
			return;
		pointerId = event.pointerId;
		beforePointer = selected;
		(event.currentTarget as HTMLElement).setPointerCapture(pointerId);
		selectAt(event);
	}}
	onpointermove={(event) => {
		if (event.pointerId === pointerId) selectAt(event);
	}}
	onpointerup={(event) => {
		if (event.pointerId !== pointerId) return;
		selectAt(event);
		pointerId = undefined;
	}}
	onpointercancel={(event) => {
		if (event.pointerId !== pointerId) return;
		selected = beforePointer;
		pointerId = undefined;
	}}
	onlostpointercapture={(event) => {
		if (event.pointerId === pointerId) pointerId = undefined;
	}}
>
	{@render children(index)}
</div>
{#if active}
	<div class="reading" aria-hidden="true">
		<strong>{active.label}</strong>
		{#each active.readings as reading (reading.label)}
			<span
				><i style:--series-color={reading.color}></i>{reading.label}
				<b>{display(reading.value)}</b></span
			>
		{/each}
	</div>
{/if}

<style>
	.surface {
		/* Drag sideways to inspect data, but let a vertical swipe scroll the page. */
		touch-action: pan-y pinch-zoom;
		cursor: crosshair;
		user-select: none;
		border-radius: 6px;
	}
	.surface:focus-visible {
		outline: 2px solid var(--mg-primary, #b59aff);
		outline-offset: 2px;
	}
	.reading {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 12px;
		padding: 6px 2px 0;
		font-size: 12px;
		line-height: 18px;
		font-variant-numeric: tabular-nums;
	}
	.reading strong {
		flex-basis: 100%;
	}
	.reading span {
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}
	.reading i {
		width: 10px;
		border-top: 2px solid var(--series-color);
	}
</style>
