<script lang="ts">
	import {
		Button,
		Checkbox,
		Dialog,
		SearchField,
		Select,
		TextField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import type { TeamSummary } from '#lib/data/model.ts';
	import {
		MAX_WATCH_GROUPS,
		watchColors,
		type WatchColor,
		type WatchGroup,
	} from './model.ts';

	let {
		groups,
		roster,
		onchange,
		disabled = false,
	}: {
		groups: WatchGroup[];
		roster: readonly TeamSummary[];
		onchange: (groups: WatchGroup[]) => void;
		disabled?: boolean;
	} = $props();
	let open = $state(false);
	let id = $state('');
	let name = $state('');
	let color = $state<WatchColor>('purple');
	let teams = $state<number[]>([]);
	let query = $state('');
	let error = $state('');
	const options = Object.keys(watchColors).map((value) => ({
		value,
		label: value[0].toUpperCase() + value.slice(1),
	}));
	const visible = $derived(
		roster.filter((team) =>
			(team.number + ' ' + team.name)
				.toLowerCase()
				.includes(query.trim().toLowerCase()),
		),
	);

	function edit(group?: WatchGroup) {
		id = group?.id ?? '';
		name = group?.name ?? '';
		color = group?.color ?? 'purple';
		teams = [...(group?.teams ?? [])];
		query = error = '';
	}

	function save() {
		const title = name.trim();
		if (!title || !teams.length) {
			error = 'Enter a name and select at least one team.';
			return;
		}
		if (title.length > 40) {
			error = 'Names must have at most 40 characters.';
			return;
		}
		if (
			groups.some(
				(group) =>
					group.id !== id && group.name.toLowerCase() === title.toLowerCase(),
			)
		) {
			error = 'Choose a unique group name.';
			return;
		}
		if (!id && groups.length >= MAX_WATCH_GROUPS) {
			error = 'You have reached the group limit.';
			return;
		}
		const group = {
			id: id || crypto.randomUUID(),
			name: title,
			color,
			teams: teams.slice(),
		};
		onchange(
			id
				? groups.map((other) => (other.id === id ? group : other))
				: [...groups, group],
		);
		edit();
	}
</script>

<Button
	variant="secondary"
	{disabled}
	onclick={() => {
		edit();
		open = true;
	}}>Watch groups</Button
>
<Dialog {open} onclose={() => (open = false)} title="Watch groups">
	<div class="editor">
		<p class="hint">
			Groups are kept on this device for your account, team, and selected event.
		</p>
		{#each groups as group (group.id)}
			<button
				class="group"
				class:active={id === group.id}
				onclick={() => edit(group)}
				aria-pressed={id === group.id}
			>
				<span class="dot" style:background={watchColors[group.color]}></span>
				<b>{group.name}</b><small>{group.teams.length} teams</small>
			</button>
		{/each}
		{#if id}<Button variant="secondary" onclick={() => edit()}>New group</Button
			>{/if}
		<TextField label="Group name" bind:value={name} maxlength={40} />
		<Select
			label="Group color"
			items={options}
			bind:value={
				() => color,
				(value) => {
					if (value && Object.hasOwn(watchColors, value))
						color = value as WatchColor;
				}
			}
		/>
		<SearchField label="Search watch teams" bind:value={query} />
		<p class="hint">{teams.length} selected</p>
		<div class="team-list">
			{#each visible as team (team.number)}
				<Checkbox
					label={team.number + ' · ' + team.name}
					checked={teams.includes(team.number)}
					onchange={(e) => {
						teams = (e.currentTarget as HTMLInputElement).checked
							? [...new Set([...teams, team.number])]
							: teams.filter((n) => n !== team.number);
					}}
				/>
			{:else}<p class="hint">No matching roster teams.</p>{/each}
		</div>
		{#if error}<p role="alert">{error}</p>{/if}
	</div>
	{#snippet actions()}
		{#if id}<Button
				variant="tertiary"
				onclick={() => {
					onchange(groups.filter((group) => group.id !== id));
					edit();
				}}>Delete group</Button
			>{/if}
		<Button variant="secondary" onclick={() => (open = false)}>Done</Button>
		<Button onclick={save}>{id ? 'Save changes' : 'Create group'}</Button>
	{/snippet}
</Dialog>

<style>
	.editor {
		display: grid;
		gap: 10px;
		max-height: min(65vh, 600px);
		overflow: auto;
		padding: 3px;
	}
	.hint {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 12px;
		margin: 0;
	}
	.group {
		display: flex;
		align-items: center;
		gap: 9px;
		padding: 9px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 7px;
		background: transparent;
		color: inherit;
		text-align: start;
	}
	.group.active {
		border-color: var(--mg-primary, #b59aff);
	}
	.group small {
		margin-left: auto;
		white-space: nowrap;
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		flex-shrink: 0;
	}
	.team-list {
		display: grid;
		gap: 8px;
		max-height: 190px;
		overflow: auto;
	}
</style>
