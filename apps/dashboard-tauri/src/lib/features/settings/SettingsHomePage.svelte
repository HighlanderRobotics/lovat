<script lang="ts">
	import {
		Button,
		Dialog,
		IconButton,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { RouteName } from '#lib/app/routing/routes.ts';
	import type { DataSources } from '#lib/data/model.ts';
	import { signOut } from '#lib/features/settings/signOut.ts';

	let { session, route, onaction }: FeaturePageProps = $props();
	const user = $derived(session.user);
	const admin = $derived(user?.role === 'admin');
	let confirmingLogout = $state(false);
	let loggingOut = $state(false);
	let logoutFailed = $state(false);

	const initials = (name: string) =>
		name
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((part) => part[0]!.toUpperCase())
			.join('') || '?';

	function teamSummary(sources: DataSources | undefined) {
		if (session.administration.loaded) {
			const rule = session.administration.rules.teamSourceRule;
			return rule.mode === 'EXCLUDE'
				? rule.items.length
					? `All except ${rule.items.length} teams`
					: 'All'
				: rule.items.length === 1
					? `Team ${rule.items[0]}`
					: `${rule.items.length} teams`;
		}
		if (!sources) return 'Unavailable';
		if (sources.teams === 'this-team')
			return user?.team ? `Just ${user.team}` : 'Just my team';
		if (sources.teams === 'all-teams') return 'All';
		return sources.teams.length === 1
			? `Team ${sources.teams[0]}`
			: `${sources.teams.length} teams`;
	}
	function tournamentSummary(sources: DataSources | undefined) {
		if (session.administration.loaded) {
			const rule = session.administration.rules.tournamentSourceRule;
			if (rule.mode === 'EXCLUDE')
				return rule.items.length
					? `All except ${rule.items.length} tournaments`
					: 'All';
			return rule.items.length === 1
				? `Just ${rule.items[0]}`
				: rule.items.length
					? `${rule.items.length} tournaments`
					: 'None';
		}
		if (!sources) return 'Unavailable';
		const count = sources.tournaments.length;
		return count === 0
			? 'None'
			: count === 1
				? `Just ${sources.tournaments[0]}`
				: `${count} tournaments`;
	}
	const keys = $derived(
		session.apiKeyCount === undefined
			? 'Unavailable'
			: session.apiKeyCount === 0
				? 'No keys'
				: `${session.apiKeyCount} key${session.apiKeyCount === 1 ? '' : 's'}`,
	);

	async function logout() {
		loggingOut = true;
		logoutFailed = false;
		try {
			await signOut();
		} catch {
			logoutFailed = true;
			loggingOut = false;
		}
	}
	const open = (route: RouteName) =>
		onaction({ type: 'navigation.open', route });
</script>

{#snippet row(title: string, value: string, route: RouteName | null)}
	<button class="row" disabled={!route} onclick={() => route && open(route)}>
		<span class="title">{title}</span>
		<span class="value">{value}</span>
		{#if route}<img
				src="/design-assets/111c6.svg"
				width="24"
				height="24"
				alt=""
			/>{/if}
	</button>
{/snippet}

<section class="settings-page">
	<header class="sr-only">
		<IconButton
			variant="tertiary"
			label="Back"
			onclick={() => onaction({ type: 'navigation.back' })}
		>
			{#snippet icon()}<img
					src="/design-assets/match-schedule/back.svg"
					width="20"
					height="20"
					alt=""
				/>{/snippet}
		</IconButton>
		<h1>Settings</h1>
		<span></span>
	</header>

	<div class="settings-body" data-layout-role="body">
		{#if user}
			<button class="profile" onclick={() => open('members.profile.self')}>
				<span class="avatar" aria-hidden="true">{initials(user.name)}</span>
				<span class="identity">
					<span class="name">{user.name}</span>
					<span class="email">{user.email}</span>
				</span>
				<img src="/design-assets/111c6.svg" width="16" height="16" alt="" />
			</button>
		{/if}

		{@render row(
			'At tournament',
			session.event?.name ?? 'None selected',
			'settings.tournament',
		)}

		<h2>Data Sourcing</h2>
		{@render row(
			'Team Source',
			teamSummary(session.sources),
			'settings.team-source',
		)}
		{@render row(
			'Tournament Source',
			tournamentSummary(session.sources),
			'settings.tournament-source',
		)}

		<h2>Integrations</h2>
		{@render row('Lovat API', keys, admin ? 'apiKeys.list' : null)}
		{#if admin}{@render row('Export data', '', 'settings.export')}{/if}

		{#if admin}
			<h2>Team</h2>
			{@render row(
				'Manage my Team',
				user?.team ? String(user.team) : '',
				'settings.team',
			)}
		{/if}

		<h2>Account</h2>
		{@render row('Contact us', '', 'settings.contact')}
		{#if route === 'settings.message-sent'}<p role="status">
				Message sent
			</p>{/if}
		<button class="row" onclick={() => (confirmingLogout = true)}>
			<span class="title">Log out</span>
		</button>
	</div>
</section>

<Dialog bind:open={confirmingLogout} title="Log out of Lovat?">
	<p class="dialog-copy">
		This signs you out and clears Lovat’s saved data on this device. Your team’s
		data on the server is not affected.
	</p>
	{#if logoutFailed}<p class="dialog-copy error" role="alert">
			Couldn’t log out. Try again.
		</p>{/if}
	{#snippet actions()}
		<Button variant="tertiary" onclick={() => (confirmingLogout = false)}
			>Cancel</Button
		>
		<Button variant="danger" disabled={loggingOut} onclick={logout}
			>{loggingOut ? 'Logging out…' : 'Log out'}</Button
		>
	{/snippet}
</Dialog>

<style>
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		overflow: hidden;
		clip-path: inset(50%);
	}
	.settings-page {
		position: absolute;
		inset: 0 0 var(--keyboard-inset, 0px);
		display: flex;
		flex-direction: column;
		background: var(--mg-base, #1f1f1f);
		color: #e6e6e6;
	}
	header {
		display: grid;
		grid-template-columns: 44px 1fr 44px;
		align-items: center;
		padding: 12px 4px 0;
	}
	h1 {
		margin: 0;
		text-align: center;
		font:
			500 var(--mg-text-title-sm, 17px) / var(--mg-text-title-sm-lh, 24px)
				Roboto,
			sans-serif;
	}
	.settings-body {
		flex: 1;
		overflow: auto;
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 26px 26px calc(90px + env(safe-area-inset-bottom));
	}
	h2 {
		margin: 12px 10px 0;
		color: #9a9a9a;
		font:
			500 13px/18px Roboto,
			sans-serif;
	}
	.row,
	.profile {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		min-height: 48px;
		padding: 12px 12px 12px 14px;
		border-radius: 10px;
		background: #292929;
		color: inherit;
		text-align: start;
		font:
			400 15px/20px Roboto,
			sans-serif;
	}
	.row:disabled {
		opacity: 1;
		cursor: default;
	}
	.row .title {
		flex-shrink: 0;
	}
	.row .value {
		flex: 1;
		min-width: 0;
		text-align: end;
		color: #9a9a9a;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.row:disabled .value {
		margin-right: 4px;
	}
	.profile {
		padding-block: 8px;
	}
	.avatar {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		flex-shrink: 0;
		border-radius: 50%;
		background: #424242;
		font-weight: 500;
	}
	.identity {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: 0;
	}
	.name {
		font-size: 15px;
		font-weight: 400;
	}
	.email {
		color: #9a9a9a;
		font-size: 13px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.dialog-copy {
		margin: 0;
		color: #b7b7b7;
	}
	.dialog-copy.error {
		color: #e59c9b;
	}
</style>
