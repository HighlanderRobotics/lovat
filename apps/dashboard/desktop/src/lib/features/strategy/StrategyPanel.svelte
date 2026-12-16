<script lang="ts">
	import { Button, TextArea } from '@highlanderrobotics/magnolia-svelte/v2';
	import type { StrategyStore } from '#lib/features/strategy/store.svelte.ts';

	let { strategy }: { strategy: StrategyStore } = $props();
	let stroke = $state('');
	let pointer: number | undefined;

	function point(event: PointerEvent) {
		const bounds = (
			event.currentTarget as SVGSVGElement
		).getBoundingClientRect();
		return `${(((event.clientX - bounds.left) / bounds.width) * 340).toFixed(1)} ${(((event.clientY - bounds.top) / bounds.height) * 178).toFixed(1)}`;
	}
	function finish(event: PointerEvent) {
		if (event.pointerId !== pointer) return;
		if (stroke) strategy.lines.push(stroke);
		stroke = '';
		pointer = undefined;
	}
</script>

{#if strategy.tab === 'Notes'}
	<TextArea
		label="Match notes"
		placeholder="Add notes for this match"
		bind:value={strategy.notes}
		rows={5}
	/>
{:else if strategy.tab === 'Whiteboards'}
	<svg
		viewBox="0 0 340 178"
		aria-label="Match whiteboard"
		role="img"
		onpointerdown={(event) => {
			event.currentTarget.setPointerCapture(event.pointerId);
			pointer = event.pointerId;
			stroke = `M${point(event)}`;
		}}
		onpointermove={(event) => {
			if (event.pointerId === pointer) stroke += ` L${point(event)}`;
		}}
		onpointerup={finish}
		onpointercancel={finish}
	>
		<rect
			x="1"
			y="1"
			width="338"
			height="176"
			rx="6"
			fill="#292929"
			stroke="#666"
		/>
		<path
			d="M114 1v176M226 1v176M170 1v176"
			stroke="#666"
			stroke-dasharray="4 4"
		/>
		<rect x="1" y="1" width="28" height="176" fill="#793f3e" />
		<rect x="311" y="1" width="28" height="176" fill="#2c3da1" />
		{#each [...strategy.lines, stroke] as line}
			<path
				d={line}
				fill="none"
				stroke="#e6e6e6"
				stroke-width="2.5"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		{/each}
	</svg>
	<Button
		variant="secondary"
		disabled={!strategy.lines.length}
		onclick={() => strategy.lines.pop()}>Undo</Button
	>
{/if}

<style>
	svg {
		display: block;
		width: 100%;
		touch-action: none;
		margin-bottom: 8px;
		cursor: crosshair;
	}
</style>
