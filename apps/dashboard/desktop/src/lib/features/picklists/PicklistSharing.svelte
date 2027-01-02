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
	let dragged = $state<string>();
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

<div class="board sharing-board">
	{#each zones as zone (zone.id)}
		<section
			class="zone"
			class:over={over === zone.id}
			aria-label={zone.label}
			ondragover={(e) => {
				if (editable && dragged) {
					e.preventDefault();
					over = zone.id;
				}
			}}
			ondragleave={(e) => {
				if (!e.currentTarget.contains(e.relatedTarget as Node))
					over = undefined;
			}}
			ondrop={(e) => {
				e.preventDefault();
				if (dragged) move(dragged, zone.id);
			}}
		>
			<h3>{zone.label}</h3>
			<div class="chips">
				{#each chips.filter((c) => c.access === zone.id) as chip (chip.id)}
					<div class="sharing-chip" class:dragging={dragged === chip.id}>
						<button
							type="button"
							draggable={editable}
							disabled={!editable}
							aria-label={chip.name +
								', ' +
								zone.label +
								'. Click to move to next zone'}
							title="Drag to move, or click to cycle permissions"
							ondragstart={(e) => {
								dragged = chip.id;
								e.dataTransfer?.setData('text/plain', chip.id);
								if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
							}}
							ondragend={() => {
								dragged = undefined;
								over = undefined;
							}}
							onclick={() =>
								move(
									chip.id,
									zones[
										(zones.findIndex((z) => z.id === zone.id) + 1) %
											zones.length
									].id,
								)}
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
		opacity: 0.45;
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
