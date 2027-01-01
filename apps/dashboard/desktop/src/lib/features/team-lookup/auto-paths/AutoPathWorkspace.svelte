<script lang="ts">
	import { Button, IconButton } from '@highlanderrobotics/magnolia-svelte/v2';
	import Icon from '#lib/components/Icon.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { AutoPath } from '#lib/models/autoPath.ts';
	import {
		eventName,
		playbackFrame,
		recordedOffset,
		summarizePaths,
		zoneName,
	} from './model.ts';
	import FieldObservations from './FieldObservations.svelte';
	let {
		paths,
		onmatch,
	}: { paths: AutoPath[]; onmatch: (key: string) => void } = $props();
	const summaries = $derived(summarizePaths(paths));
	let selectedId = $state<number | null>(null);
	let mode = $state<'path' | 'heatmap'>('path');
	let step = $state(0);
	let playing = $state(false);
	const selected = $derived(
		summaries.find((row) => row.id === selectedId) ?? summaries[0],
	);
	const timeline = $derived(selected?.path.timeline ?? []);
	const frame = $derived(playbackFrame(timeline, step));
	const total = $derived(
		summaries.every((row) => row.frequency !== null)
			? summaries.reduce((sum, row) => sum + row.frequency!, 0)
			: null,
	);
	$effect(() => {
		paths;
		selectedId = null;
		step = 0;
		playing = false;
	});
	$effect(() => {
		const run = playing && mode === 'path';
		const count = timeline.length;
		if (!run || count === 0) return;
		const timer = setInterval(() => {
			step = Math.min(count - 1, step + 1);
			if (step >= count - 1) playing = false;
		}, 650);
		return () => clearInterval(timer);
	});
	function select(id: number) {
		selectedId = id;
		step = 0;
		playing = false;
		mode = 'path';
	}
	function advance(delta: number) {
		playing = false;
		step = Math.min(
			Math.max(0, timeline.length - 1),
			Math.max(0, step + delta),
		);
	}
	function toggle() {
		if (playing) {
			playing = false;
			return;
		}
		if (timeline.length < 2) return;
		if (step >= timeline.length - 1) step = 0;
		playing = true;
	}
	const fmt = (value: number | null) =>
		value === null
			? '—'
			: value.toLocaleString(undefined, { maximumFractionDigits: 1 });
</script>

<section class="workspace" aria-label="Auto path analysis">
	<div class="heading">
		<div>
			<h2>Autonomous paths</h2>
			<small
				>{summaries.length} route {summaries.length === 1
					? 'group'
					: 'groups'}{total !== null
					? ' · ' + total + ' report observations'
					: ''}</small
			>
		</div>
		<div class="mode" role="group" aria-label="Auto path views">
			<Button
				variant="secondary"
				onclick={() => {
					mode = 'path';
					playing = false;
				}}
				disabled={mode === 'path'}>Playback</Button
			>
			<Button
				variant="secondary"
				onclick={() => {
					mode = 'heatmap';
					playing = false;
				}}
				disabled={mode === 'heatmap'}>Locations</Button
			>
		</div>
	</div>
	{#if !summaries.length}
		<EmptyState
			title="No autonomous paths recorded"
			body="This metric has no recorded route groups in the selected sources."
		/>
	{:else}
		<p class="hint">
			Groups are ranked by report frequency, not verified unique matches. Each
			group has a representative sequence.
		</p>
		<div class="layout">
			<div class="routes">
				<h3>Common routes</h3>
				<div class="route-list">
					{#each summaries as row (row.id)}
						<button
							type="button"
							class="route"
							aria-pressed={selected?.id === row.id}
							onclick={() => select(row.id)}
						>
							<span class="route-title">{row.path.shortDescription}</span>
							<span class="numbers"
								><strong>{row.frequency ?? '—'}</strong> reports
								<span
									>{row.matchLinks.length} matches · {fmt(row.average)} avg recorded
									event pts</span
								></span
							>
							{#if row.frequency !== null && total && total > 0}
								<span class="meter"
									><span style:width={(row.frequency / total) * 100 + '%'}
									></span></span
								>
							{/if}
						</button>
					{/each}
				</div>
			</div>
			<div class="detail">
				<FieldObservations {paths} path={selected?.path} index={step} {mode} />
				{#if mode === 'path' && selected}
					<div
						class="controls"
						role="group"
						aria-label="Recorded event playback"
					>
						<IconButton
							variant="tertiary"
							label="Previous auto event"
							disabled={step === 0}
							onclick={() => advance(-1)}
						>
							{#snippet icon()}<Icon name="skip_previous" />{/snippet}
						</IconButton>
						<IconButton
							variant="secondary"
							label={playing ? 'Pause auto events' : 'Play auto events'}
							disabled={timeline.length < 2}
							onclick={toggle}
						>
							{#snippet icon()}<Icon
									name={playing ? 'pause' : 'play_arrow'}
								/>{/snippet}
						</IconButton>
						<IconButton
							variant="tertiary"
							label="Next auto event"
							disabled={step >= timeline.length - 1}
							onclick={() => advance(1)}
						>
							{#snippet icon()}<Icon name="skip_next" />{/snippet}
						</IconButton>
						<span
							>{timeline.length ? step + 1 : 0}/{timeline.length} events</span
						>
					</div>
					{#if frame.current}
						<div class="event" aria-live="polite">
							<strong>{eventName(frame.current)}</strong>
							<small
								>{zoneName(frame.current.location)} · {recordedOffset(
									frame.current.timestamp,
								)} recorded offset</small
							>
						</div>
					{:else}<p class="hint">No recorded events in this group.</p>{/if}
					<p class="hint">
						Playback advances event by event; timing is not synchronized to
						match video.
					</p>
					{#if selected.matchLinks.length}
						<h3>Recorded matches</h3>
						<div class="match-list">
							{#each selected.matchLinks as linked (linked.key)}
								<button
									type="button"
									class="match"
									onclick={() => onmatch(linked.key)}
									aria-label={'Open ' +
										linked.label +
										' at ' +
										linked.tournament}
								>
									<strong>{linked.label}</strong><span>{linked.tournament}</span
									><Icon name="chevron_right" size={18} />
								</button>
							{/each}
						</div>
					{/if}
				{/if}
			</div>
		</div>
	{/if}
</section>

<style>
	.workspace {
		border: 1px solid var(--mg-line-subtle, #414141);
		border-radius: 10px;
		background: var(--mg-overlay, #262626);
		padding: 12px;
		display: grid;
		gap: 10px;
		margin-top: 10px;
		min-width: 0;
	}
	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 8px;
	}
	h2,
	h3 {
		margin: 0;
		font:
			500 17px/24px Heebo,
			sans-serif;
	}
	h3 {
		font-size: 14px;
	}
	.heading small,
	.hint,
	.numbers,
	.event small {
		font-size: 12px;
		color: var(--mg-fg-secondary, #b7b7b7);
		line-height: 1.5;
	}
	.hint {
		margin: 0;
	}
	.mode {
		display: flex;
		align-items: center;
		gap: 5px;
	}
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		min-width: 0;
	}
	@container (min-width:680px) {
		.layout {
			grid-template-columns: minmax(200px, 0.85fr) minmax(0, 1.15fr);
		}
	}
	.workspace {
		container-type: inline-size;
	}
	.routes,
	.detail {
		display: grid;
		align-content: start;
		gap: 8px;
		min-width: 0;
	}
	.route-list,
	.match-list {
		display: grid;
		gap: 6px;
		max-height: 340px;
		overflow: auto;
		scrollbar-gutter: stable;
	}
	.route {
		border: 1px solid var(--mg-line-subtle, #414141);
		border-radius: 7px;
		padding: 8px 10px;
		text-align: left;
		background: transparent;
		color: inherit;
		display: grid;
		gap: 5px;
		min-width: 0;
	}
	.route[aria-pressed='true'] {
		background: var(--mg-control-selected, #373737);
		border-color: var(--mg-line-accent, #b59aff);
	}
	button:focus-visible {
		outline: 2px solid var(--mg-line-accent, #b59aff);
		outline-offset: -2px;
	}
	.route-title {
		font-weight: 500;
		overflow-wrap: anywhere;
	}
	.numbers {
		display: flex;
		align-items: baseline;
		gap: 5px;
		flex-wrap: wrap;
	}
	.numbers strong {
		color: var(--mg-fg-primary, #e7e7e7);
		font-size: 17px;
		font-variant-numeric: tabular-nums;
	}
	.numbers span {
		margin-left: auto;
	}
	.meter {
		background: var(--mg-line-subtle, #414141);
		height: 5px;
		border-radius: 4px;
		overflow: hidden;
	}
	.meter span {
		display: block;
		max-width: 100%;
		height: 100%;
		background: #b59aff;
		border-radius: 4px;
	}
	.controls {
		display: flex;
		gap: 5px;
		align-items: center;
		justify-content: center;
	}
	.controls span {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 13px;
		white-space: nowrap;
	}
	.event {
		padding: 8px;
		border: 1px solid var(--mg-line-subtle, #414141);
		border-radius: 7px;
		display: grid;
		gap: 2px;
	}
	.event strong {
		font-size: 14px;
	}
	.match {
		display: flex;
		align-items: center;
		gap: 8px;
		text-align: left;
		padding: 7px;
		background: transparent;
		border: 1px solid var(--mg-line-subtle, #414141);
		border-radius: 6px;
		color: inherit;
		min-height: 36px;
	}
	.match span {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 12px;
	}
</style>
