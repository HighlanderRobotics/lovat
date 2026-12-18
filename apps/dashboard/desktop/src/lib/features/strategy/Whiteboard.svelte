<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { Button, Popover } from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import { toast } from '#lib/toast.svelte.ts';
	import type { TeamSummary } from '#lib/data/model.ts';
	import type {
		Phase,
		Stroke,
		TeamMarker,
	} from '#lib/features/strategy/model.ts';
	import {
		displayBoardPoint,
		portraitBoardPoint,
		pointInField,
	} from '#lib/features/strategy/model.ts';
	let {
		strokes,
		teams = [],
		markers = [],
		redTeams = [],
		blueTeams = [],
		onmarkers = () => {},
		editable,
		temporary = false,
		desktop = false,
		phase = 'auto',
		matchLabel,
		onphase,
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
		temporary?: boolean;
		desktop?: boolean;
		phase?: Phase;
		matchLabel?: string;
		onphase?: (phase: Phase) => void;
		onsave: (strokes: Stroke[]) => void;
		onclose: () => void;
	} = $props();
	let draft = $state<Stroke[]>([]),
		paletteOpen = $state(false),
		drawing = $state<Stroke>(),
		color = $state('#dddddd'),
		erase = $state(false),
		arrow = $state(false),
		dirty = $state(false),
		history = $state<Stroke[][]>([]),
		redoHistory = $state<Stroke[][]>([]);
	let beforeStroke: Stroke[] | undefined;
	let pointer: number | undefined;
	let field: HTMLDivElement;
	let positions = $state<TeamMarker[]>([]);
	$effect(() => {
		positions = JSON.parse(JSON.stringify(markers));
	});
	function moveMarker(event: PointerEvent, team: number) {
		if (!editable || !event.buttons) return;
		const rect = field.getBoundingClientRect();
		const [x, y] = portraitBoardPoint(
			pointInField(
				event.clientX,
				event.clientY,
				rect.left,
				rect.top,
				rect.width,
				rect.height,
			),
			desktop,
		);
		positions = positions.map((marker) =>
			marker.team === team ? { team, x, y } : marker,
		);
	}
	function saveMarkers() {
		try {
			onmarkers(positions);
		} catch (e) {
			toast.error(
				e instanceof Error ? e.message : 'Could not save team positions.',
			);
		}
	}
	function markerKey(event: KeyboardEvent, team: number) {
		if (
			!editable ||
			!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)
		)
			return;
		event.preventDefault();
		positions = positions.map((marker) => {
			if (marker.team !== team) return marker;
			const [x, y] = displayBoardPoint([marker.x, marker.y], desktop);
			const clamp = (value: number) => Math.max(0, Math.min(1, value));
			const [nextX, nextY] = portraitBoardPoint(
				[
					clamp(
						x +
							(event.key === 'ArrowRight'
								? 0.02
								: event.key === 'ArrowLeft'
									? -0.02
									: 0),
					),
					clamp(
						y +
							(event.key === 'ArrowDown'
								? 0.02
								: event.key === 'ArrowUp'
									? -0.02
									: 0),
					),
				],
				desktop,
			);
			return { ...marker, x: nextX, y: nextY };
		});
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
		return portraitBoardPoint(
			pointInField(
				event.clientX,
				event.clientY,
				box.left,
				box.top,
				box.width,
				box.height,
			),
			desktop,
		);
	}
	function commit() {
		try {
			onsave(draft);
			dirty = false;
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Could not save the board.');
		}
	}
	function remember(before: Stroke[]) {
		history = [...history.slice(-39), before];
		redoHistory = [];
	}
	function undo() {
		const previous = history.at(-1);
		if (!editable || !previous) return;
		redoHistory = [...redoHistory, draft];
		history = history.slice(0, -1);
		draft = previous;
		dirty = true;
		commit();
	}
	function redo() {
		const next = redoHistory.at(-1);
		if (!editable || !next) return;
		history = [...history, draft];
		redoHistory = redoHistory.slice(0, -1);
		draft = next;
		dirty = true;
		commit();
	}
	function arrowPoints(
		start: [number, number],
		tip: [number, number],
	): [number, number][] {
		// Measure direction in field units so the arrowhead is not skewed by the field's aspect ratio.
		const dx = (tip[0] - start[0]) * 368;
		const dy = (tip[1] - start[1]) * 748;
		const length = Math.hypot(dx, dy);
		if (length < 2) return [start, tip];
		const head = Math.min(12, length * 0.45);
		const angle = Math.atan2(dy, dx);
		const wing = (offset: number): [number, number] => [
			Math.max(
				0,
				Math.min(1, tip[0] - (Math.cos(angle + offset) * head) / 368),
			),
			Math.max(
				0,
				Math.min(1, tip[1] - (Math.sin(angle + offset) * head) / 748),
			),
		];
		return [start, tip, wing(0.55), tip, wing(-0.55)];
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
		beforeStroke = draft;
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
		if (arrow) {
			drawing = {
				...drawing,
				points: arrowPoints(drawing.points[0]!, point(event)),
			};
			return;
		}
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
		if (beforeStroke && draft !== beforeStroke) remember(beforeStroke);
		beforeStroke = undefined;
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

<div class="whiteboard-editor" class:desktop>
	{#if desktop}
		<div
			class="board-desktop-toolbar"
			role="toolbar"
			aria-label="Whiteboard editing tools"
		>
			{#if onphase}
				<div class="phase-bar" aria-label="Whiteboard phase">
					{#each [{ id: 'auto', text: 'Auto' }, { id: 'transition', text: 'Transition' }, { id: 'inactive', text: 'Inactive' }, { id: 'active', text: 'Active' }, { id: 'endgame', text: 'Endgame' }] as item (item.id)}
						<button
							aria-pressed={item.id === phase}
							onclick={() => onphase?.(item.id as Phase)}>{item.text}</button
						>
					{/each}
				</div>
			{/if}
			<div class="phase-bar">
				<button
					disabled={!editable}
					aria-pressed={!arrow && !erase}
					onclick={() => {
						arrow = false;
						erase = false;
					}}>Pen</button
				>
				<button
					disabled={!editable}
					aria-pressed={arrow && !erase}
					onclick={() => {
						arrow = true;
						erase = false;
					}}>Arrow</button
				>
				<button
					disabled={!editable}
					aria-pressed={erase}
					onclick={() => {
						arrow = false;
						erase = !erase;
					}}>Eraser</button
				>
				<button disabled={!editable || !history.length} onclick={undo}
					>Undo</button
				>
				<button disabled={!editable || !redoHistory.length} onclick={redo}
					>Redo</button
				>
			</div>
		</div>
	{/if}
	<div class="board-layout">
		<div class="field" role="presentation" bind:this={field}>
			<img
				class="field-image"
				src="/design-assets/fcd7d.svg"
				width="748"
				height="367.628"
				alt="2026 competition field"
			/>
			<svg
				viewBox={desktop ? '0 0 748 368' : '0 0 368 748'}
				role="img"
				aria-label="Match whiteboard"
				onpointerdown={down}
				onpointermove={move}
				onpointerup={end}
				onpointercancel={() => {
					drawing = undefined;
					pointer = undefined;
					if (beforeStroke && erase) draft = beforeStroke;
					beforeStroke = undefined;
				}}
				style:touch-action={editable ? 'none' : 'auto'}
				><g transform={desktop ? 'translate(0 368) rotate(-90)' : undefined}
					><rect
						width="368"
						height="748"
						fill="transparent"
						aria-hidden="true"
					/>{#each [...draft, ...(drawing ? [drawing] : [])] as stroke (stroke.id)}<path
							d={path(stroke)}
							fill="none"
							stroke={stroke.color}
							stroke-width={stroke.width}
							stroke-linecap="round"
							stroke-linejoin="round"
						/>{/each}</g
				></svg
			>
			{#each positions as marker (marker.team)}
				{@const position = displayBoardPoint([marker.x, marker.y], desktop)}
				<button
					class="team-marker"
					class:blue={blueTeams.includes(marker.team)}
					class:red={redTeams.includes(marker.team)}
					style:left={`${position[0] * 100}%`}
					style:top={`${position[1] * 100}%`}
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
		{#if desktop}
			<aside class="board-info" aria-label="Active board">
				<h2>Active board</h2>
				<dl>
					{#if matchLabel}<div>
							<dt>Match</dt>
							<dd>{matchLabel}</dd>
						</div>{/if}
					<div>
						<dt>Layer</dt>
						<dd>{phase}</dd>
					</div>
				</dl>
				<div class="board-actions">
					<Button
						variant="secondary"
						onclick={() => {
							if (dirty && editable) commit();
							onclose();
						}}>Back to plan</Button
					>
					{#if editable}<Button onclick={commit}>Save board</Button>{/if}
				</div>
			</aside>
		{/if}
	</div>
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
		<Popover title="Color palette" bind:open={paletteOpen}>
			{#snippet trigger(attributes)}
				<button
					{...attributes}
					class="tool"
					disabled={!editable}
					aria-label="More colors"
				>
					<Icon name="palette" />
				</button>
			{/snippet}
			<div class="full-palette" role="group" aria-label="Color palette">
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
			</div>
		</Popover>
		{#if !desktop}<button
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
			>{/if}
	</div>
	{#if !temporary}
		<p class="save-state" role="status">
			{editable
				? dirty
					? 'Unsaved changes'
					: 'Saved on this device'
				: 'Read-only board'}
		</p>
	{/if}
</div>

<style>
	.full-palette {
		display: grid;
		grid-template-columns: repeat(8, minmax(0, 1fr));
		gap: 8px;
	}
	.swatch {
		width: 100%;
		aspect-ratio: 1;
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

	.board-layout {
		display: contents;
	}
	.whiteboard-editor.desktop {
		position: relative;
		display: flex;
		align-items: stretch;
		overflow: visible;
		gap: 16px;
	}
	.desktop .board-layout {
		display: grid;
		grid-template-columns: minmax(0, 4fr) minmax(185px, 1fr);
		align-items: start;
		gap: 20px;
		order: 2;
	}
	.desktop .field {
		width: 100%;
		height: auto;
		aspect-ratio: 748 / 368;
		border-radius: 8px;
	}
	.desktop .field-image {
		left: 0;
		top: 0;
		transform: none;
		width: 100%;
		height: 100%;
	}
	.desktop .palette,
	.board-desktop-toolbar,
	.board-info {
		border-radius: 8px;
		border: 1px solid var(--mg-line-subtle, #424242);
		background: var(--mg-surface, #252525);
	}
	.desktop .palette {
		order: 1;
		position: relative;
		inset: auto;
		justify-content: start;
		gap: 10px;
		width: 100%;
		height: auto;
		padding: 6px 12px;
	}
	.desktop .palette :is(.color, .tool) {
		width: 26px;
		height: 26px;
	}
	.board-desktop-toolbar {
		display: flex;
		gap: 16px;
		justify-content: space-between;
		flex-wrap: wrap;
		padding: 8px;
	}
	.phase-bar {
		display: flex;
		gap: 4px;
		flex-wrap: wrap;
	}
	.phase-bar button {
		padding: 7px 10px;
		border-radius: 6px;
		background: transparent;
		color: inherit;
	}
	.phase-bar button:is(:hover, [aria-pressed='true']) {
		background: var(--mg-control-selected, #373737);
	}
	.phase-bar button:disabled {
		opacity: 0.55;
	}
	.board-info {
		padding: 14px;
	}
	.board-info h2 {
		margin: 0 0 12px;
		font-size: 16px;
	}
	.board-info dl {
		display: grid;
		gap: 12px;
		margin: 0 0 16px;
	}
	.board-info dt {
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.board-info dd {
		margin: 0;
		text-transform: capitalize;
	}
	.board-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.desktop .team-marker {
		width: 44px;
		height: 44px;
		border-width: 3px;
		box-shadow: none;
	}
</style>
