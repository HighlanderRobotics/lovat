<script lang="ts">
	import { Select, Button } from '@highlanderrobotics/magnolia-svelte/v2';
	import Icon from '#lib/components/Icon.svelte';
	import type {
		AccessLevel,
		PicklistPermissions,
	} from './workspace/collaboration.ts';
	type Person = { id: string; name: string; role: string };
	let {
		permissions = $bindable(),
		members,
		editable,
		loading = false,
	}: {
		permissions: PicklistPermissions;
		members: Person[];
		editable: boolean;
		loading?: boolean;
	} = $props();
	const zones: { id: AccessLevel; label: string }[] = [
		{ id: 'edit', label: 'Edit' },
		{ id: 'view', label: 'View' },
		{ id: 'none', label: 'No access' },
	];
	let adding = $state(false);
	let chosen = $state('');
	let board = $state<HTMLDivElement>();
	let dragged = $state<string>();
	let floating = $state<{
		x: number;
		y: number;
		width: number;
		height: number;
	}>();
	let pointer:
		| {
				id: number;
				chip: string;
				startX: number;
				startY: number;
				offsetX: number;
				offsetY: number;
				width: number;
				height: number;
				target: HTMLButtonElement;
		  }
		| undefined;
	let suppressClick = false;
	let over = $state<AccessLevel>();
	const available = $derived(
		members.filter((m) => !permissions.users.some((u) => u.id === m.id)),
	);
	const chips = $derived([
		{
			id: 'leads',
			name: 'All scouting leads',
			access: permissions.leads,
			role: true,
		},
		{
			id: 'members',
			name: 'All team members',
			access: permissions.members,
			role: true,
		},
		...permissions.users.map((u) => ({
			id: 'user:' + u.id,
			name: members.find((m) => m.id === u.id)?.name ?? 'Former member',
			access: u.access,
			role: false,
		})),
	]);
	function move(id: string, access: AccessLevel) {
		if (!editable) return;
		if (id === 'leads' || id === 'members')
			permissions = { ...permissions, [id]: access };
		else
			permissions = {
				...permissions,
				users: permissions.users.map((u) =>
					'user:' + u.id === id ? { ...u, access } : u,
				),
			};
		dragged = undefined;
		over = undefined;
	}
	function zoneAt(x: number, y: number): AccessLevel | undefined {
		const target = document
			.elementFromPoint(x, y)
			?.closest<HTMLElement>('[data-sharing-zone]');
		if (target && board?.contains(target))
			return target.dataset.sharingZone as AccessLevel;
	}
	function beginDrag(event: PointerEvent, chip: string) {
		if (!editable || event.button !== 0 || !event.isPrimary || pointer) return;
		suppressClick = false;
		const target = event.currentTarget as HTMLButtonElement;
		const rect = target.closest('.sharing-chip')!.getBoundingClientRect();
		pointer = {
			id: event.pointerId,
			chip,
			startX: event.clientX,
			startY: event.clientY,
			offsetX: event.clientX - rect.left,
			offsetY: event.clientY - rect.top,
			width: rect.width,
			height: rect.height,
			target,
		};
		target.setPointerCapture(event.pointerId);
	}
	function drag(event: PointerEvent) {
		if (!pointer || pointer.id !== event.pointerId || !board) return;
		if (
			!dragged &&
			Math.hypot(
				event.clientX - pointer.startX,
				event.clientY - pointer.startY,
			) < 5
		)
			return;
		dragged = pointer.chip;
		suppressClick = true;
		const rect = board.getBoundingClientRect();
		floating = {
			x: event.clientX - rect.left - pointer.offsetX,
			y: event.clientY - rect.top - pointer.offsetY,
			width: pointer.width,
			height: pointer.height,
		};
		over = zoneAt(event.clientX, event.clientY);
		event.preventDefault();
	}
	function endDrag(event?: PointerEvent, commit = false) {
		if (!pointer || (event && event.pointerId !== pointer.id)) return;
		const active = pointer;
		const destination =
			commit && event && dragged
				? zoneAt(event.clientX, event.clientY)
				: undefined;
		pointer = undefined;
		if (active.target.hasPointerCapture(active.id))
			active.target.releasePointerCapture(active.id);
		floating = undefined;
		if (destination && dragged) move(active.chip, destination);
		dragged = undefined;
		over = undefined;
	}
	function cycle(event: MouseEvent, id: string, access: AccessLevel) {
		// Pointer releases after a drag can synthesize click events; never cycle twice.
		if (event.detail !== 0 && suppressClick) {
			suppressClick = false;
			return;
		}
		move(
			id,
			zones[(zones.findIndex((z) => z.id === access) + 1) % zones.length].id,
		);
	}
	function add() {
		if (!editable || !available.some((m) => m.id === chosen)) return;
		permissions = {
			...permissions,
			users: [...permissions.users, { id: chosen, access: 'none' }],
		};
		chosen = '';
		adding = false;
	}
	function remove(id: string) {
		permissions = {
			...permissions,
			users: permissions.users.filter((u) => 'user:' + u.id !== id),
		};
	}
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key === 'Escape' && pointer) {
			event.preventDefault();
			event.stopPropagation();
			endDrag();
		}
	}}
/>
<div class="board sharing-board" bind:this={board}>
	{#each zones as zone (zone.id)}
		<section
			class="zone"
			class:over={over === zone.id}
			aria-label={zone.label}
			data-sharing-zone={zone.id}
		>
			<h3>{zone.label}</h3>
			<div class="chips">
				{#each chips.filter((c) => c.access === zone.id) as chip (chip.id)}
					<div class="sharing-chip" class:dragging={dragged === chip.id}>
						<button
							type="button"
							disabled={!editable}
							aria-label={chip.name +
								', ' +
								zone.label +
								'. Click to move to next zone'}
							title="Drag to move, or click to cycle permissions"
							onpointerdown={(event) => beginDrag(event, chip.id)}
							onpointermove={drag}
							onpointerup={(event) => endDrag(event, true)}
							onpointercancel={(event) => endDrag(event)}
							onlostpointercapture={(event) => endDrag(event)}
							onclick={(event) => cycle(event, chip.id, zone.id)}
						>
							<Icon
								name={chip.id === 'leads'
									? 'shield'
									: chip.role
										? 'users'
										: 'user'}
								size={22}
							/>
							{chip.name}
						</button>
						{#if !chip.role && editable}<button
								class="remove"
								type="button"
								aria-label={'Remove ' + chip.name + ' override'}
								onclick={() => remove(chip.id)}
								><Icon name="close" size={18} /></button
							>{/if}
					</div>
				{/each}
				{#if !chips.some((c) => c.access === zone.id)}<span class="empty"
						>Drop here</span
					>{/if}
			</div>
		</section>
	{/each}
	{#if dragged && floating}
		{@const chip = chips.find((c) => c.id === dragged)}
		{#if chip}
			<div
				class="sharing-chip floating-chip"
				aria-hidden="true"
				style:left={floating.x + 'px'}
				style:top={floating.y + 'px'}
				style:width={floating.width + 'px'}
				style:min-height={floating.height + 'px'}
			>
				<span class="floating-label"
					><Icon
						name={chip.id === 'leads' ? 'shield' : chip.role ? 'users' : 'user'}
						size={22}
					/>{chip.name}</span
				>
				{#if !chip.role}<span class="floating-close"
						><Icon name="close" size={18} /></span
					>{/if}
			</div>
		{/if}
	{/if}
</div>
{#if editable}
	{#if adding}
		<div class="add-member">
			<Select
				label="Team member"
				items={available.map((m) => ({ value: m.id, label: m.name }))}
				bind:value={chosen}
			/>
			<Button disabled={!chosen || loading} onclick={add}>Add</Button><Button
				variant="tertiary"
				onclick={() => {
					adding = false;
					chosen = '';
				}}>Cancel</Button
			>
		</div>
	{:else}
		<Button
			variant="secondary"
			disabled={loading || !available.length}
			onclick={() => (adding = true)}
			>{#snippet icon()}<Icon name="add" size={22} />{/snippet}Add user</Button
		>
	{/if}
{/if}

<style>
	:global(
		.design-viewport:not(.reference-mode) dialog.mg2-dialog:has(.sharing-board)
	) {
		width: min(500px, calc(100vw - 32px));
		max-width: none;
	}
	.board {
		position: relative;
		display: grid;
		gap: 10px;
		margin: 12px 0;
	}
	.zone {
		padding: 14px;
		border: 1px solid var(--border, #7775);
		border-radius: 9px;
		min-height: 106px;
		transition:
			background 0.15s,
			border-color 0.15s;
	}
	.sharing-chip:hover {
		border-color: #a5a5ad;
	}
	.zone.over {
		border-color: #9775dc;
		background: #9775dc18;
	}
	h3 {
		margin: 0 0 9px;
		font-size: 15px;
		font-weight: 600;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 9px;
		align-items: center;
	}
	.sharing-chip {
		display: inline-flex;
		align-items: center;
		border: 1px solid var(--border, #7775);
		background: var(--surface-raised, #8882);
		border-radius: 8px;
		min-height: 44px;
	}
	.sharing-chip.dragging {
		opacity: 0.25;
	}
	.sharing-chip button {
		display: flex;
		align-items: center;
		gap: 9px;
		border: none;
		background: transparent;
		color: inherit;
		font: inherit;
		font-size: 15px;
		min-height: 44px;
		height: auto;
		justify-content: flex-start;
		padding: 10px 12px;
		cursor: grab;
		touch-action: none;
		user-select: none;
	}
	.floating-chip {
		position: absolute;
		z-index: 20;
		pointer-events: none;
		background: var(--mg-v2-color-bg-overlay, #353535);
		border-color: var(--mg-primary, #b59aff);
		transform: scale(1.045);
		transform-origin: center;
		opacity: 1;
	}
	.floating-label {
		display: flex;
		align-items: center;
		gap: 9px;
		padding: 10px 12px;
		font-size: 15px;
	}
	.floating-close {
		display: flex;
		align-items: center;
		padding-right: 12px;
	}
	@media (prefers-reduced-motion: reduce) {
		.floating-chip {
			transform: none;
		}
	}
	.sharing-chip button:disabled {
		cursor: default;
	}
	.sharing-chip .remove {
		cursor: pointer;
		padding-left: 0;
	}
	.empty {
		font-size: 12px;
		opacity: 0.7;
	}
	.add-member {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: end;
	}
	@media (prefers-reduced-motion: reduce) {
		.zone {
			transition: none;
		}
	}
</style>
