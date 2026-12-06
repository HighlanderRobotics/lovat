<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { untrack } from 'svelte';
	import type { TeamSummary } from '#lib/data/model.ts';
	import type { Stroke, TeamMarker } from '#lib/features/strategy/model.ts';
	import { pointInField } from '#lib/features/strategy/model.ts';
	let {
		strokes,
		teams = [],
		markers = [],
		redTeams = [],
		blueTeams = [],
		onmarkers = () => {},
		editable,
		onsave,
		onclose,
	}: {
		strokes: Stroke[];
		teams?: TeamSummary[];
		markers?: TeamMarker[];
		redTeams?: number[];
		blueTeams?: number[];
		onmarkers?: (markers: TeamMarker[]) => void;
		editable: boolean;
		onsave: (strokes: Stroke[]) => void;
		onclose: () => void;
	} = $props();
	let draft = $state<Stroke[]>([]),
		paletteOpen = $state(false),
		drawing = $state<Stroke>(),
		color = $state('#dddddd'),
		erase = $state(false),
		error = $state(''),
		dirty = $state(false);
	let pointer: number | undefined;
	let field: HTMLDivElement;
	let positions = $state<TeamMarker[]>([]);
	$effect(() => {
		positions = JSON.parse(JSON.stringify(markers));
	});
	function moveMarker(event: PointerEvent, team: number) {
		if (!editable || !event.buttons) return;
		const rect = field.getBoundingClientRect();
		const [x, y] = pointInField(
			event.clientX,
			event.clientY,
			rect.left,
			rect.top,
			rect.width,
			rect.height,
		);
		positions = positions.map((marker) =>
			marker.team === team ? { team, x, y } : marker,
		);
	}
	function saveMarkers() {
		try {
			onmarkers(positions);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not save team positions.';
		}
	}
	function markerKey(event: KeyboardEvent, team: number) {
		if (
			!editable ||
			!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)
		)
			return;
		event.preventDefault();
		positions = positions.map((m) =>
			m.team === team
				? {
						...m,
						x: Math.max(
							0,
							Math.min(
								1,
								m.x +
									(event.key === 'ArrowRight'
										? 0.02
										: event.key === 'ArrowLeft'
											? -0.02
											: 0),
							),
						),
						y: Math.max(
							0,
							Math.min(
								1,
								m.y +
									(event.key === 'ArrowDown'
										? 0.02
										: event.key === 'ArrowUp'
											? -0.02
											: 0),
							),
						),
					}
				: m,
		);
		saveMarkers();
	}
	$effect(() => {
		const input = strokes;
		untrack(() => {
			if (!dirty) draft = JSON.parse(JSON.stringify(input));
		});
	});
	$effect(() => {
		if (!editable) {
			drawing = undefined;
			pointer = undefined;
		}
	});
	const colors = ['#dddddd', '#ff3b40', '#ffd500', '#22c45b', '#008cff'];
	function point(event: PointerEvent): [number, number] {
		const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
		return pointInField(
			event.clientX,
			event.clientY,
			box.left,
			box.top,
			box.width,
			box.height,
		);
	}
	function commit() {
		try {
			onsave(draft);
			dirty = false;
			error = '';
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not save the board.';
		}
	}
	function eraseAt(pt: [number, number]) {
		const near = (a: [number, number], b: [number, number]) => {
			const dx = b[0] - a[0],
				dy = b[1] - a[1];
			const t = Math.max(
				0,
				Math.min(
					1,
					((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) /
						(dx * dx + dy * dy || 1),
				),
			);
			return Math.hypot(pt[0] - a[0] - t * dx, pt[1] - a[1] - t * dy) < 0.035;
		};
		const next = draft.filter(
			(stroke) =>
				!stroke.points.some((a, i) => near(a, stroke.points[i + 1] ?? a)),
		);
		if (next.length !== draft.length) {
			draft = next;
			dirty = true;
		}
	}

	function down(event: PointerEvent) {
		if (!editable || !event.isPrimary) return;
		const target = event.currentTarget as SVGSVGElement;
		target.setPointerCapture(event.pointerId);
		pointer = event.pointerId;
		const pt = point(event);
		if (erase) {
			eraseAt(pt);
			return;
		}
		drawing = { id: crypto.randomUUID(), color, width: 3, points: [pt] };
	}
	function move(event: PointerEvent) {
		if (!editable || event.pointerId !== pointer) return;
		if (erase) {
			eraseAt(point(event));
			return;
		}
		if (!drawing) return;
		const samples = event.getCoalescedEvents?.();
		for (const sample of samples?.length ? samples : [event]) {
			if (drawing.points.length >= 4096) break;
			const pt = point({
				...event,
				clientX: sample.clientX,
				clientY: sample.clientY,
				currentTarget: event.currentTarget,
			} as PointerEvent);
			const last = drawing.points.at(-1)!;
			if (Math.hypot(last[0] - pt[0], last[1] - pt[1]) > 0.002)
				drawing.points.push(pt);
		}
	}
	function end(event: PointerEvent) {
		if (event.pointerId !== pointer) return;
		if (editable && drawing && drawing.points.length) {
			draft = [...draft, drawing];
			dirty = true;
			commit();
		}
		if (erase && dirty) commit();
		drawing = undefined;
		pointer = undefined;
	}
	const path = (stroke: Stroke) =>
		stroke.points
			.map(
				(point, index) =>
					`${index ? 'L' : 'M'}${point[0] * 368} ${point[1] * 748}`,
			)
			.join(' ');
</script>

<div class="whiteboard-editor">
	<div class="field" role="presentation" bind:this={field}>
		<img
			class="field-image"
			src="/design-assets/fcd7d.svg"
			width="748"
			height="367.628"
			alt="2026 competition field"
		/>
		<svg
			viewBox="0 0 368 748"
			role="img"
			aria-label="Match whiteboard"
			onpointerdown={down}
			onpointermove={move}
			onpointerup={end}
			onpointercancel={() => {
				drawing = undefined;
				pointer = undefined;
			}}
			style:touch-action={editable ? 'none' : 'auto'}
			><rect
				width="368"
				height="748"
				fill="transparent"
				aria-hidden="true"
			/>{#each [...draft, ...(drawing ? [drawing] : [])] as stroke}<path
					d={path(stroke)}
					fill="none"
					stroke={stroke.color}
					stroke-width={stroke.width}
					stroke-linecap="round"
					stroke-linejoin="round"
				/>{/each}</svg
		>
		{#each positions as marker}<button
				class="team-marker"
				class:blue={blueTeams.includes(marker.team)}
				class:red={redTeams.includes(marker.team)}
				style:left={`${marker.x * 100}%`}
				style:top={`${marker.y * 100}%`}
				aria-label={`Move team ${marker.team}`}
				disabled={!editable}
				onpointerdown={(event) => {
					if (editable)
						(event.currentTarget as HTMLElement).setPointerCapture(
							event.pointerId,
						);
				}}
				onpointermove={(event) => moveMarker(event, marker.team)}
				onpointerup={saveMarkers}
				onkeydown={(event) => markerKey(event, marker.team)}
				>{#if teams.find((team) => team.number === marker.team)?.branding.logo}<img
						src={teams.find((team) => team.number === marker.team)?.branding
							.logo}
						width="36"
						height="36"
						alt=""
					/>{:else}{marker.team}{/if}</button
			>{/each}
	</div>
	{#if error}<p role="alert">{error}</p>{/if}
	<div class="palette" role="toolbar" aria-label="Whiteboard tools">
		{#each colors as value}<button
				disabled={!editable}
				class="color"
				style:background={value}
				aria-label={`Draw ${value}`}
				aria-pressed={!erase && color === value}
				onclick={() => {
					color = value;
					erase = false;
				}}
			></button>{/each}
		<button
			class="tool"
			disabled={!editable}
			aria-label="More colors"
			aria-expanded={paletteOpen}
			onclick={() => (paletteOpen = !paletteOpen)}
			><Icon name="palette" /></button
		>
		<button
			class="tool"
			disabled={!editable}
			aria-label="Eraser"
			aria-pressed={erase}
			onclick={() => {
				erase = !erase;
				paletteOpen = false;
			}}><Icon name="ink_eraser" /></button
		>
		<button
			class="close-board"
			aria-label="Exit whiteboard"
			onclick={() => {
				if (dirty && editable) commit();
				onclose();
			}}><Icon name="close" /></button
		>
		{#if paletteOpen}<div
				class="full-palette"
				role="group"
				aria-label="Color palette"
			>
				{#each ['#ffffff', '#bdbdbd', '#757575', '#000000', '#ff3b40', '#ff8c00', '#ffd500', '#b4d932', '#22c45b', '#00bfa5', '#00bcd4', '#008cff', '#3747dc', '#7c4dff', '#b842d1', '#ff4081'] as value}<button
						class="swatch"
						style:background={value}
						aria-label={`Draw ${value}`}
						aria-pressed={!erase && color === value}
						onclick={() => {
							color = value;
							erase = false;
							paletteOpen = false;
						}}
					></button>{/each}
				<label
					>Custom color<input
						type="color"
						value={color}
						oninput={(e) => {
							color = e.currentTarget.value;
							erase = false;
						}}
					/></label
				>
			</div>{/if}
	</div>
	<p class="save-state" role="status">
		{editable
			? dirty
				? 'Unsaved changes'
				: 'Saved on this device'
			: 'Read-only board'}
	</p>
</div>

<style>
	.full-palette {
		position: absolute;
		bottom: 73px;
		left: 10px;
		right: 10px;
		display: grid;
		grid-template-columns: repeat(8, 1fr);
		gap: 8px;
		background: #292929;
		border: 1px solid #424242;
		border-radius: 12px;
		padding: 12px;
		box-shadow: 0 8px 20px #0008;
	}
	.swatch {
		width: 30px;
		height: 30px;
		border: 1px solid #aaa6;
		border-radius: 50%;
	}
	.full-palette label {
		grid-column: 1/-1;
		display: flex;
		justify-content: space-between;
		align-items: center;
		font:
			400 13px/20px Roboto,
			sans-serif;
	}
	.tool[aria-pressed='true'] {
		outline: 2px solid #b59aff;
	}
	.close-board {
		color: #e6e6e6;
		background: #333 !important;
	}
	.close-board {
		position: relative;
		width: 40px;
		height: 40px;
		background: transparent;
		border: 0;
		border-radius: 50%;
	}

	.whiteboard-editor {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		overflow: auto;
	}
	.field {
		position: relative;
		width: 367.628px;
		height: 748px;
		flex-shrink: 0;
		overflow: hidden;
		border: 1px solid #424242;
		background: var(--mg-base, #1f1f1f);
	}
	.field-image {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 748px;
		height: 367.628px;
		max-width: none;
		transform: translate(-50%, -50%) rotate(-90deg);
		pointer-events: none;
	}
	.field svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.team-marker {
		position: absolute;
		transform: translate(-50%, -50%);
		width: 54px;
		height: 54px;
		border: 5px solid #777;
		box-shadow: 0 0 14px #7775;
		border-radius: 8px;
		background: #fff;
		color: #e6e6e6;
		font-size: 12px;
		touch-action: none;
	}
	.team-marker.red {
		border-color: #a72d31;
		box-shadow: 0 0 16px #ef535080;
	}
	.team-marker.blue {
		border-color: #3436b2;
		box-shadow: 0 0 16px #536dfe80;
	}
	.palette {
		position: sticky;
		bottom: 0;
		z-index: 3;
		background: #1f1f1f;
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 393px;
		height: 65px;
		padding: 8px 10px;
		flex-shrink: 0;
	}
	.color,
	.tool {
		flex-shrink: 0;
		position: relative;
		width: 40px;
		height: 40px;
		background: transparent;
		border-radius: 50%;
		border: 2px solid transparent;
	}
	.color[aria-pressed='true'] {
		outline: 2px solid var(--mg-primary, #b59aff);
		outline-offset: 1px;
	}
	.tool {
		background: #333;
		color: inherit;
	}
	.save-state {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		font:
			400 12px/18px Roboto,
			sans-serif;
		color: var(--mg-fg-secondary, #b7b7b7);
	}
</style>
