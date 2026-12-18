<script lang="ts">
	import SkeletonRows from '#lib/shared/loading/SkeletonRows.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import {
		Button,
		IconButton,
		Dialog,
		TextField,
		TextArea,
		SearchField,
		Checkbox,
		Radio,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { clearAnalysisCaches } from '#lib/sourceSettings.ts';
	import { getTeams } from '#lib/api/endpoints.ts';
	import type { TournamentSummary, TeamSummary } from '#lib/data/model.ts';
	import { onDestroy, untrack } from 'svelte';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import Page from '#lib/shared/workspace/Page.svelte';
	import DesktopAccountPage from './DesktopAccountPage.svelte';
	import type { SourcePreferences } from '#lib/contracts/sourceRules.ts';
	import {
		downloadText,
		loadDraft,
		saveDraft,
	} from '#lib/shared/workspace/storage.ts';
	import { signOut } from '#lib/features/settings/signOut.ts';
	let {
		session,
		route,
		onaction,
		desktop = false,
	}: FeaturePageProps = $props();
	const store = $derived(session.administration),
		admin = $derived(session.user?.role === 'admin'),
		keysPage = $derived(route.startsWith('apiKeys.')),
		memberPage = $derived(route.startsWith('members.')),
		selfPage = $derived(route.includes('.self')),
		sourcePage = $derived(route.includes('source')),
		exportPage = $derived(route === 'settings.export'),
		contactPage = $derived(route === 'settings.contact'),
		teamPage = $derived(route === 'settings.team');
	let searchOpen = $state(false);
	let changingTeamEmail = $state(false);
	let query = $state(''),
		name = $state(''),
		email = $state(''),
		secret = $state(''),
		selected = $state<string[]>([]),
		error = $state(''),
		notice = $state(''),
		busy = $state(false),
		dialog = $state<
			| 'create'
			| 'rename'
			| 'revoke'
			| 'promote'
			| 'remove'
			| 'rename-member'
			| 'delete-self'
			| null
		>(null),
		subject = $state(''),
		message = $state(''),
		grain = $state<'report' | 'team' | 'team-match'>('report'),
		rules = $state<SourcePreferences>({
			teamSourceRule: { mode: 'EXCLUDE', items: [] },
			tournamentSourceRule: { mode: 'INCLUDE', items: [] },
		});
	let sourceTeams = $state<TeamSummary[]>([]),
		sourceEvents = $state<TournamentSummary[]>([]),
		sourceLoading = $state(false),
		sourceTotal = $state(0);
	let searchGeneration = 0;
	$effect(() => {
		const search = query;
		const scope = route;
		if (!scope.includes('source')) return;
		const request = ++searchGeneration;
		const timer = setTimeout(
			() =>
				untrack(async () => {
					sourceLoading = true;
					try {
						if (scope.includes('team-source')) {
							if (session.data.kind === 'mock') {
								sourceTeams = (session.roster ?? []).filter((team) =>
									`${team.number} ${team.name}`
										.toLowerCase()
										.includes(search.toLowerCase()),
								);
								sourceTotal = sourceTeams.length;
							} else {
								const result = await getTeams({ take: 100, filter: search });
								if (request !== searchGeneration) return;
								sourceTeams = result.teams.map((team) => ({
									...team,
									branding: {},
								}));
								sourceTotal = result.total;
							}
						} else {
							const result = await session.data.listTournaments(search);
							if (request !== searchGeneration) return;
							sourceEvents = result;
						}
					} catch (e) {
						if (request === searchGeneration)
							error =
								e instanceof Error ? e.message : 'Could not search sources.';
					} finally {
						if (request === searchGeneration) sourceLoading = false;
					}
				}),
			150,
		);
		return () => {
			clearTimeout(timer);
			searchGeneration++;
		};
	});
	const member = $derived(
		selfPage ? store.members.find((item) => item.self) : store.member,
	);
	const listedMembers = $derived(
		store.members.filter(
			(item) =>
				(route.startsWith('members.promote') ? item.role === 'member' : true) &&
				`${item.name} ${item.email}`
					.toLowerCase()
					.includes(query.toLowerCase()),
		),
	);
	const title = $derived(
		keysPage
			? 'Manage API Keys'
			: sourcePage
				? route.includes('team-source')
					? 'Use Data From Teams'
					: 'Use Data From Tournaments'
				: contactPage
					? 'Contact Us'
					: exportPage
						? 'Export Data'
						: teamPage
							? 'Manage my Team'
							: memberPage
								? selfPage
									? 'My Account'
									: route.startsWith('members.profile')
										? (member?.name ?? 'Member')
										: 'Members'
								: 'Settings',
	);
	const profilePage = $derived(
		memberPage && route.startsWith('members.profile'),
	);
	const promotionPage = $derived(
		memberPage && route.startsWith('members.promote'),
	);
	const desktopSection = $derived(
		keysPage
			? 'API keys'
			: profilePage
				? 'Members'
				: memberPage
					? undefined
					: 'Settings',
	);
	const desktopTitle = $derived(
		selfPage
			? 'Your profile'
			: promotionPage
				? 'Promote analysts'
				: teamPage
					? 'Manage team'
					: keysPage
						? 'Manage API keys'
						: sourcePage
							? route.includes('team-source')
								? 'Team sources'
								: 'Tournament sources'
							: contactPage
								? 'Contact us'
								: exportPage
									? 'Export data'
									: memberPage && !profilePage
										? 'Members'
										: title,
	);
	const panelTitle = $derived(
		keysPage
			? 'Workspace API keys'
			: sourcePage
				? 'Source selection'
				: contactPage
					? 'Send feedback'
					: exportPage
						? 'Export settings'
						: teamPage
							? 'Team profile'
							: profilePage
								? 'Member details'
								: 'Team members',
	);
	const sideTitle = $derived(
		sourcePage
			? 'Selection'
			: contactPage
				? 'Message context'
				: teamPage && admin
					? 'Verification'
					: profilePage && member
						? 'Access'
						: memberPage && !profilePage
							? 'Workspace access'
							: undefined,
	);
	const dateFormat = new Intl.DateTimeFormat(undefined, {
		month: 'short',
		day: 'numeric',
	});
	function roleName(role: 'admin' | 'member' | null) {
		return role === 'admin'
			? 'Admin'
			: role === 'member'
				? 'Member'
				: 'Unknown';
	}
	const back = () => onaction({ type: 'navigation.back' });
	async function run(action: () => void | Promise<void>) {
		if (busy) return;
		busy = true;
		error = '';
		try {
			await action();
		} catch (e) {
			error =
				e instanceof Error
					? e.message
					: 'Could not save. Your changes are still here.';
		} finally {
			busy = false;
		}
	}
	function toggle(id: string, checked: boolean) {
		selected = checked
			? [...new Set([...selected, id])]
			: selected.filter((item) => item !== id);
	}
	$effect(() => {
		const id = route;
		untrack(() => {
			secret = '';
			selected = [];
			name = '';
			error = '';
			if (id.includes('source'))
				rules = JSON.parse(JSON.stringify(store.rules));
			if (id === 'settings.team') email = store.email;
			if (id === 'settings.contact') {
				const draft = loadDraft(
					session.data.kind === 'mock'
						? 'demo'
						: (session.user?.email ?? 'anonymous'),
					'contact',
					{ subject: '', message: '' },
				);
				subject = draft.subject;
				message = draft.message;
			}
		});
	});
	$effect(() => {
		if (contactPage)
			saveDraft(
				session.data.kind === 'mock'
					? 'demo'
					: (session.user?.email ?? 'anonymous'),
				'contact',
				{ subject, message },
			);
	});
	onDestroy(() => {
		secret = '';
	});
	async function send() {
		await run(async () => {
			if (!subject.trim()) throw new Error('Enter a subject.');
			if (!message.trim()) throw new Error('Enter a message.');
			if (session.data.kind !== 'mock')
				throw new Error(
					'Messaging is not available on this connection yet. Your draft is kept.',
				);
			subject = '';
			message = '';
			notice = 'Message sent';
			onaction({
				type: 'navigation.open',
				route: 'settings.message-sent',
				replace: true,
			});
		});
	}
	function lastUsed(seconds: number) {
		const elapsed = Math.max(0, Math.floor(Date.now() / 1000 - seconds));
		if (elapsed < 60) return 'Just now';
		const unit = elapsed < 3600 ? 'minute' : elapsed < 86400 ? 'hour' : 'day';
		return new Intl.RelativeTimeFormat('en', { numeric: 'always' }).format(
			-Math.floor(
				elapsed / (unit === 'minute' ? 60 : unit === 'hour' ? 3600 : 86400),
			),
			unit,
		);
	}
	function showDialog(value: typeof dialog) {
		name = '';
		error = '';
		dialog = value;
	}
</script>

{#snippet pageActions()}{#if desktop && keysPage && admin}
		<IconButton
			label="Refresh keys"
			variant="tertiary"
			disabled={busy}
			onclick={() => run(() => store.refreshKeys())}
		>
			{#snippet icon()}<img
					src="/design-assets/match-schedule/refresh.svg"
					width="20"
					height="20"
					alt=""
				/>{/snippet}
		</IconButton>
		<Button onclick={() => showDialog('create')}>Create key</Button>
	{:else if desktop && memberPage && !profilePage && !promotionPage && admin}
		<Button
			onclick={() =>
				onaction({ type: 'navigation.open', route: 'members.promote' })}
			>Promote analysts</Button
		>
	{:else if memberPage && route.startsWith('members.profile') && member && (member.self || admin)}<IconButton
			label="Rename"
			variant="tertiary"
			onclick={() => {
				name = member!.name;
				dialog = 'rename-member';
			}}
			>{#snippet icon()}<img
					src="/design-assets/d943f.svg"
					width="24"
					height="24"
					alt=""
				/>{/snippet}</IconButton
		>{:else if !desktop && memberPage && !route.startsWith('members.profile')}<IconButton
			label="Search members"
			variant="tertiary"
			onclick={() => (searchOpen = !searchOpen)}
			>{#snippet icon()}<img
					src="/design-assets/cc651.svg"
					width="24"
					height="24"
					alt=""
				/>{/snippet}</IconButton
		>{:else if !desktop && sourcePage}<IconButton
			label="Search sources"
			variant="tertiary"
			onclick={() => (searchOpen = !searchOpen)}
			>{#snippet icon()}<img
					src="/design-assets/cc651.svg"
					width="24"
					height="24"
					alt=""
				/>{/snippet}</IconButton
		>{:else if keysPage}<IconButton
			label="Refresh keys"
			variant="tertiary"
			disabled={busy}
			onclick={() => run(() => store.refreshKeys())}
			>{#snippet icon()}<img
					src="/design-assets/match-schedule/refresh.svg"
					width="20"
					height="20"
					alt=""
				/>{/snippet}</IconButton
		>{/if}{/snippet}

{#snippet content()}
	{#if error}<p role="alert" class="notice danger">
			{error}
		</p>{/if}{#if notice}<p role="status" class="notice">{notice}</p>{/if}
	{#if keysPage}
		{#if !admin}<EmptyState
				title="Admin access required"
				body="API keys can only be managed by an Admin."
			/>{:else}
			<div class="key-table" class:desktop-keys={desktop}>
				<div class="key-row heading">
					<Checkbox
						label="Select all keys"
						checked={store.keys.length > 0 &&
							selected.length === store.keys.length}
						onchange={(e) =>
							(selected = (e.currentTarget as HTMLInputElement).checked
								? store.keys.map((k) => k.id)
								: [])}
					/><span>Name</span>{#if desktop}<span>Created</span>{/if}<span
						>Last used</span
					><span>Requests</span>
				</div>
				{#each store.keys as key}<div class="key-row">
						<Checkbox
							label={`Select ${key.name}`}
							checked={selected.includes(key.id)}
							onchange={(e) =>
								toggle(key.id, (e.currentTarget as HTMLInputElement).checked)}
						/><span>{key.name}</span>{#if desktop}<span
								>{key.createdAt > 0
									? dateFormat.format(key.createdAt * 1000)
									: '—'}</span
							>{/if}<small
							>{key.lastUsed ? lastUsed(key.lastUsed) : 'Never'}</small
						><span>{key.requests.toLocaleString()}</span>
					</div>{/each}
			</div>
			{#if !store.keys.length}<EmptyState
					title="No keys"
					body={desktop ? '' : 'Create a key for an integration.'}
				/>{/if}{#if selected.length === 1}<Button
					variant="secondary"
					onclick={() => showDialog('rename')}>Rename key</Button
				>{/if}{#if selected.length}<Button
					variant="danger"
					onclick={() => showDialog('revoke')}
					>Revoke {selected.length} keys</Button
				>{/if}
		{/if}
	{:else if sourcePage}
		{#if desktop || searchOpen}<div class:desktop-search={desktop}>
				<SearchField
					label={route.includes('team-source')
						? 'Search teams'
						: 'Search tournaments'}
					bind:value={query}
				/>
			</div>{/if}
		{#if route.includes('team-source')}
			{#if sourceLoading}<SkeletonRows label="Searching sources" />{/if}
			{#each sourceTeams as team}<label class="source-row"
					><Checkbox
						label={`Team ${team.number}`}
						checked={rules.teamSourceRule.mode === 'EXCLUDE'
							? !rules.teamSourceRule.items.includes(team.number)
							: rules.teamSourceRule.items.includes(team.number)}
						onchange={(e) => {
							const checked = (e.currentTarget as HTMLInputElement).checked;
							const items = new Set(rules.teamSourceRule.items);
							if (rules.teamSourceRule.mode === 'EXCLUDE' ? !checked : checked)
								items.add(team.number);
							else items.delete(team.number);
							rules.teamSourceRule = {
								...rules.teamSourceRule,
								items: [...items],
							};
						}}
					/></label
				>{/each}
			{#if sourceTeams.length < sourceTotal}<Button
					variant="tertiary"
					disabled={busy}
					onclick={() =>
						run(async () => {
							const request = searchGeneration;
							const result = await getTeams({
								take: 100,
								skip: sourceTeams.length,
								filter: query,
							});
							if (request === searchGeneration) {
								sourceTeams = [
									...sourceTeams,
									...result.teams
										.filter(
											(team) =>
												!sourceTeams.some(
													(existing) => existing.number === team.number,
												),
										)
										.map((team) => ({ ...team, branding: {} })),
								];
								sourceTotal = result.total;
							}
						})}>Load more teams</Button
				>{/if}
		{:else}
			{#each [...new Set( [...sourceEvents.map((event) => event.key), ...rules.tournamentSourceRule.items] )].filter((id) => !query || sourceEvents.some((event) => event.key === id)) as id}<label
					class="source-row"
					><Checkbox
						label={sourceEvents.find((event) => event.key === id)?.name ?? id}
						checked={rules.tournamentSourceRule.items.includes(id)}
						onchange={(e) => {
							rules.tournamentSourceRule.items = (
								e.currentTarget as HTMLInputElement
							).checked
								? [...new Set([...rules.tournamentSourceRule.items, id])]
								: rules.tournamentSourceRule.items.filter((key) => key !== id);
						}}
					/></label
				>{/each}
		{/if}
	{:else if contactPage}
		<div class="fields">
			<TextField label="Subject" bind:value={subject} /><TextArea
				label="Message"
				bind:value={message}
				rows={5}
			/><small>{message.length} / 280</small><Button
				disabled={busy}
				onclick={send}>Send Message</Button
			>
		</div>
	{:else if exportPage}
		{#if admin}<p class="notice">
				{session.event?.name ?? 'Choose a tournament first'}
			</p>
			<fieldset>
				{#each [{ value: 'report', label: 'By report', hint: 'Each row is one report’s data' }, { value: 'team', label: 'By team', hint: 'Each row is one team’s data' }, { value: 'team-match', label: 'By team and match', hint: 'Each row is one team’s data from one match' }] as item}<label
						class="choice"
						class:chosen={grain === item.value}
						><Radio
							label=""
							aria-label={item.label}
							value={item.value}
							group={grain}
							onchange={() => (grain = item.value as typeof grain)}
						/><span
							><strong>{item.label}</strong><small>{item.hint}</small></span
						></label
					>{/each}
			</fieldset>{:else}<EmptyState
				title="Admin access required"
				body="Only an Admin can export team data."
			/>{/if}
	{:else if teamPage}
		{#if !admin}<EmptyState
				title="Admin access required"
				body="Only an Admin can manage this team."
			/>{:else}
			<div class="team-admin">
				<div class="team-banner">
					{#if session.roster?.find((team) => team.number === session.user?.team)?.branding.logo}<img
							src={session.roster?.find(
								(team) => team.number === session.user?.team,
							)?.branding.logo}
							width="38"
							height="38"
							alt=""
						/>{/if}<span>FRC Team {session.user?.team}</span>
				</div>
				<button class="admin-row" onclick={() => (changingTeamEmail = true)}
					><span>Email</span><small>{email || 'Not set'}</small><img
						src="/design-assets/111c6.svg"
						width="16"
						height="16"
						alt=""
					/></button
				>
				<h2>Users</h2>
				<button
					class="admin-row"
					onclick={() =>
						onaction({ type: 'navigation.open', route: 'members.list' })}
					><span>View all members</span><small>{store.members.length}</small
					><img
						src="/design-assets/111c6.svg"
						width="16"
						height="16"
						alt=""
					/></button
				>
				<button
					class="admin-row"
					onclick={() =>
						onaction({ type: 'navigation.open', route: 'members.promote' })}
					><span>Promote Analysts</span><img
						src="/design-assets/111c6.svg"
						width="16"
						height="16"
						alt=""
					/></button
				>
				<h2>Stats</h2>
				{#each ['Reports Submitted', 'Matches Scouted', 'Tournaments Scouted'] as label}<div
						class="admin-row"
					>
						<span>{label}</span><small>—</small>
					</div>{/each}
				<div class="thanks">
					<span
						><img
							src="/design-assets/8862c.svg"
							width="24"
							height="24"
							alt=""
						/></span
					><strong>Thanks for using Lovat!</strong>
				</div>
				{#if store.pendingEmail}<p class="notice">
						Check your inbox at {store.pendingEmail}. Your pending address is
						not verified yet.
					</p>
					{#if store.demo}<Button
							onclick={() => run(() => store.verifyDemoEmail())}
							>Simulate verification</Button
						>{/if}{/if}
			</div>{/if}
	{:else if memberPage && route.startsWith('members.profile')}
		{#if member && desktop}
			<dl class="desktop-details">
				<div>
					<dt>Name</dt>
					<dd>{member.name}</dd>
				</div>
				<div>
					<dt>Team</dt>
					<dd>{session.user?.team ? 'FRC ' + session.user.team : '—'}</dd>
				</div>
				<div>
					<dt>Role</dt>
					<dd>{roleName(member.role)}</dd>
				</div>
			</dl>
		{:else if member}<div class="profile">
				<span class="avatar"
					>{member.name
						.split(/\s+/)
						.map((p) => p[0])
						.slice(0, 2)
						.join('')}</span
				>
				<h2>{member.name}</h2>
				<p>FRC {session.user?.team}</p>
				<p>
					{member.role === 'admin'
						? 'Admin'
						: member.role === 'member'
							? 'Member'
							: 'Role unavailable'}
				</p>
			</div>{:else}<EmptyState
				title="Member unavailable"
				body="This membership is no longer visible."
			/>{/if}
	{:else if memberPage}
		{#if desktop || searchOpen}<div class:desktop-search={desktop}>
				<SearchField
					label="Search members"
					placeholder="Search members"
					bind:value={query}
				/>
			</div>{/if}{#each listedMembers as person (person.id)}
			<div
				class:desktop-member-row={desktop}
				class:selectable={desktop && promotionPage && admin}
			>
				<button
					class="list-row card"
					onclick={() => {
						store.selectedMember = person.id;
						onaction({
							type: 'navigation.open',
							route: person.self
								? 'members.profile.self'
								: admin
									? 'members.profile.admin'
									: 'members.profile.viewer',
						});
					}}
					>{#if !desktop}<span class="avatar small"
							>{person.name
								.split(/\s+/)
								.map((p) => p[0])
								.slice(0, 2)
								.join('')}</span
						>{/if}<span class="text"
						><strong>{person.name}</strong><small>{person.email}</small></span
					><small
						>{person.role === 'admin'
							? 'Admin'
							: person.role === 'member'
								? 'Member'
								: 'Unknown'}</small
					></button
				>{#if route.startsWith('members.promote') && person.role === 'member' && admin}<Checkbox
						label={`Promote ${person.name}`}
						checked={selected.includes(person.id)}
						onchange={(e) =>
							toggle(person.id, (e.currentTarget as HTMLInputElement).checked)}
					/>{/if}
			</div>{/each}{#if !listedMembers.length}<EmptyState
				title="No members found"
				body="Try another search."
			/>{/if}
	{/if}
{/snippet}

{#snippet pageFooter()}{#if memberPage && route.startsWith('members.profile') && member}{#if member.self}<Button
				onclick={() =>
					run(() =>
						session.data.kind === 'mock'
							? onaction({ type: 'navigation.open', route: 'home' })
							: signOut(),
					)}>Log out</Button
			><Button variant="danger" onclick={() => showDialog('delete-self')}
				>Delete my Account</Button
			>{:else if admin}{#if member.role === 'member'}<Button
					onclick={() => {
						selected = [member!.id];
						dialog = 'promote';
					}}>Promote to Admin</Button
				>{/if}<Button variant="danger" onclick={() => showDialog('remove')}
				>Remove from team</Button
			>{/if}{:else if !desktop && keysPage && admin}<Button
			onclick={() => showDialog('create')}>Create a new key</Button
		>{:else if sourcePage}<div class="source-actions">
			<Button
				variant="secondary"
				onclick={() => {
					if (route.includes('team-source'))
						rules.teamSourceRule = {
							mode: 'INCLUDE',
							items: session.user?.team ? [session.user.team] : [],
						};
					else
						rules.tournamentSourceRule = {
							mode: 'INCLUDE',
							items: session.event ? [session.event.id] : [],
						};
				}}
				>{route.includes('team-source')
					? 'Just my team'
					: 'Just this tournament'}</Button
			>
			<Button
				variant="secondary"
				onclick={() => {
					if (route.includes('team-source'))
						rules.teamSourceRule = { mode: 'EXCLUDE', items: [] };
					else
						rules.tournamentSourceRule = {
							mode: 'INCLUDE',
							items: sourceEvents.map((event) => event.key),
						};
				}}>Select all</Button
			>
		</div>
		<Button
			disabled={busy}
			onclick={() =>
				run(async () => {
					await store.applySources(
						rules,
						route.includes('team-source') ? 'team' : 'tournament',
					);
					session.sources = {
						teams:
							rules.teamSourceRule.mode === 'EXCLUDE'
								? 'all-teams'
								: rules.teamSourceRule.items,
						tournaments: rules.tournamentSourceRule.items,
					};
					clearAnalysisCaches();
					session.dataRevision++;
					notice = 'Sources saved';
					back();
				})}>Apply changes</Button
		>{:else if exportPage && admin}<Button
			disabled={busy || !session.event}
			onclick={() =>
				run(async () => {
					if (!session.event) return;
					const text = await store.exportData(
						session.event.id,
						grain,
						session.standings.map((row) => ({
							team: row.team.number,
							name: row.team.name,
							rank: row.rank,
						})),
					);
					downloadText(
						`lovat-${session.event.id}-${grain}.csv`,
						text,
						'text/csv',
					);
					notice = 'Export downloaded';
				})}>Export Data</Button
		>{:else if route.startsWith('members.promote') && admin}<Button
			disabled={!selected.length}
			onclick={() => (dialog = 'promote')}
			>Promote {selected.length} Members</Button
		>{/if}{/snippet}

{#snippet panelAside()}
	<dl class="desktop-details">
		{#if sourcePage}
			<div>
				<dt>Mode</dt>
				<dd>
					{route.includes('team-source') &&
					rules.teamSourceRule.mode === 'EXCLUDE'
						? 'Include all other teams'
						: 'Include selected sources'}
				</dd>
			</div>
			<div>
				<dt>Applied to</dt>
				<dd>Dashboard analysis</dd>
			</div>
		{:else if contactPage}
			<div>
				<dt>App</dt>
				<dd>Lovat Dashboard</dd>
			</div>
			<div>
				<dt>Workspace</dt>
				<dd>{session.user?.team ? 'FRC ' + session.user.team : 'Personal'}</dd>
			</div>
		{:else if teamPage}
			<div>
				<dt>Status</dt>
				<dd>
					{store.pendingEmail
						? 'Pending confirmation'
						: store.verified
							? 'Verified'
							: 'Not verified'}
				</dd>
			</div>
		{:else if profilePage && member}
			<div>
				<dt>Email</dt>
				<dd>{member.email || '—'}</dd>
			</div>
		{:else if memberPage}
			<div>
				<dt>Admin</dt>
				<dd>Manage members and team settings</dd>
			</div>
			<div>
				<dt>Member</dt>
				<dd>Access team scouting data</dd>
			</div>
		{/if}
	</dl>
{/snippet}

{#if desktop}
	<DesktopAccountPage
		title={desktopTitle}
		section={desktopSection}
		{panelTitle}
		{sideTitle}
		{back}
		aside={sideTitle ? panelAside : undefined}
		actions={pageActions}
		footer={pageFooter}
	>
		<div class="desktop-panel-content">{@render content()}</div>
	</DesktopAccountPage>
{:else}
	<Page
		title={memberPage && route.startsWith('members.profile') ? '' : title}
		{back}
		wash={memberPage}
		profileHeader={memberPage && route.startsWith('members.profile')}
	>
		{#snippet actions()}{@render pageActions()}{/snippet}
		{@render content()}
		{#snippet footer()}{@render pageFooter()}{/snippet}
	</Page>
{/if}
<Dialog bind:open={changingTeamEmail} title="Change team email"
	><TextField label="Team email" bind:value={email} />
	<p class="notice">
		{store.verified ? 'Verified email' : 'Verification required'}
	</p>
	{#snippet actions()}<Button
			variant="tertiary"
			onclick={() => (changingTeamEmail = false)}>Cancel</Button
		><Button
			disabled={busy}
			onclick={() =>
				run(async () => {
					await store.requestEmail(email);
					changingTeamEmail = false;
				})}>Change team email</Button
		>{/snippet}</Dialog
>
<Dialog
	open={!!dialog}
	onclose={() => (dialog = null)}
	title={dialog === 'create'
		? 'Create an API key'
		: dialog === 'rename'
			? 'Rename key'
			: dialog === 'revoke'
				? 'Revoke selected keys?'
				: dialog === 'promote'
					? 'Promote to Admin?'
					: dialog === 'remove'
						? 'Remove from team?'
						: dialog === 'delete-self'
							? 'Delete your account?'
							: 'Rename member'}
>
	{#if dialog === 'create'}<p class="key-description">
			This key allows access to the Lovat API using your account. You are
			responsible for the use of this key. Keep it safe, and do not publicly
			distribute it.
		</p>{/if}
	{#if dialog === 'create' || dialog === 'rename' || dialog === 'rename-member'}<TextField
			class={dialog === 'create' ? 'key-create-name' : ''}
			placeholder="Name"
			label="Name"
			bind:value={name}
		/>{:else}<p>
			{dialog === 'revoke'
				? `Revoke ${selected.length} keys? Integrations using them will stop working.`
				: dialog === 'promote'
					? 'Promotion gives full workspace management access and cannot be undone here.'
					: dialog === 'remove'
						? 'This removes this membership, preserving historical report attribution.'
						: 'This deletes your account. Keep another Admin on the team before continuing.'}
		</p>{/if}{#if error}<p role="alert">{error}</p>{/if}
	{#snippet actions()}<Button
			variant="tertiary"
			disabled={busy}
			onclick={() => (dialog = null)}>Cancel</Button
		><Button
			disabled={busy}
			variant={['revoke', 'remove', 'delete-self'].includes(dialog ?? '')
				? 'danger'
				: 'primary'}
			onclick={() =>
				run(async () => {
					if (dialog === 'create') {
						secret = await store.createKey(name);
					}
					if (dialog === 'rename') await store.renameKey(selected[0], name);
					if (dialog === 'revoke') await store.revokeKeys(selected);
					if (dialog === 'promote') await store.promote(selected);
					if (dialog === 'remove' && member)
						await store.removeMember(member.id);
					if (dialog === 'rename-member' && member)
						await store.renameMember(member.id, name);
					if (dialog === 'delete-self') {
						await store.removeSelf();
						if (!store.demo) await signOut();
						else onaction({ type: 'navigation.open', route: 'home' });
					}
					dialog = null;
					selected = [];
					notice = 'Changes saved';
				})}
			>{dialog === 'create'
				? 'Create'
				: dialog === 'rename' || dialog === 'rename-member'
					? 'Save'
					: dialog === 'promote'
						? 'Promote'
						: dialog === 'revoke'
							? 'Revoke'
							: dialog === 'remove'
								? 'Remove'
								: 'Delete account'}</Button
		>{/snippet}
</Dialog>
<Dialog open={!!secret} onclose={() => (secret = '')} title="API Key Created!">
	<div class="secret-field">
		<code class="secret" data-copyable>{secret}</code><IconButton
			variant="tertiary"
			label="Copy key"
			onclick={() =>
				navigator.clipboard
					.writeText(secret)
					.catch(() => (notice = 'Select the secret and copy it manually.'))}
			>{#snippet icon()}<img
					src="/design-assets/27a90.svg"
					width="24"
					height="24"
					alt=""
				/>{/snippet}</IconButton
		>
	</div>
	<p class="key-description">
		You will not be able to access it again, so copy it down and store it in a
		safe place
	</p>
	{#snippet actions()}<Button onclick={() => (secret = '')}>Done</Button
		>{/snippet}
</Dialog>

<style>
	.desktop-panel-content {
		min-width: 0;
	}
	.desktop-panel-content .fields {
		max-width: min(100%, 520px);
	}
	.desktop-search {
		width: min(100%, 300px);
		margin-bottom: 12px;
	}
	.desktop-keys .key-row {
		grid-template-columns:
			24px minmax(0, 2fr) minmax(64px, 1fr) minmax(76px, 1fr)
			minmax(72px, 0.75fr);
		padding-inline: 0;
	}
	.desktop-keys .key-row :global(.mg2-choice) {
		min-height: 24px;
	}
	.desktop-member-row {
		display: flex;
		align-items: center;
		gap: 12px;
		border-bottom: 1px solid var(--mg-line-subtle, #353535);
	}
	.desktop-member-row:last-child {
		border-bottom: 0;
	}
	.desktop-member-row .list-row {
		display: flex;
		align-items: center;
		width: 100%;
		min-height: 52px;
		gap: 8px;
		text-align: start;
		background: transparent;
		border: 0;
		margin: 0;
		padding: 8px;
	}
	.desktop-member-row .text {
		display: grid;
		flex: 1;
		min-width: 0;
	}
	.desktop-member-row .list-row:hover {
		background: var(--mg-hover, #343434);
	}
	.desktop-member-row.selectable .list-row {
		flex: 1;
		min-width: 0;
	}
	.desktop-member-row .list-row small {
		color: var(--mg-fg-secondary, #b7b7b7);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.desktop-details,
	.desktop-details dd {
		margin: 0;
	}
	.desktop-details > div {
		display: grid;
		gap: 3px;
		padding: 9px 0;
	}
	.desktop-details > div + div {
		border-top: 1px solid var(--mg-line-subtle, #353535);
	}
	.desktop-details dt {
		font-size: var(--mg-text-body-sm, 13px);
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.desktop-details dd {
		overflow-wrap: anywhere;
	}
	.key-description {
		margin: 0;
		color: #b8b8b8;
		font:
			400 15px/22px Roboto,
			sans-serif;
	}
	:global(.key-create-name > label) {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	.secret-field {
		display: flex;
		gap: 4px;
		align-items: center;
		width: 100%;
		border: 1px solid #b59aff;
		border-radius: 8px;
		background: #1f1f1f;
		box-shadow: 0 0 0 2px #ffffff26;
	}
	.secret-field .secret {
		flex: 1;
		min-width: 0;
		padding: 10px 12px;
		background: transparent;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		color: #9a9a9a;
		font:
			400 15px/22px Roboto,
			sans-serif;
	}

	.profile h2 {
		font:
			500 28px/40px Heebo,
			sans-serif;
		margin: 8px 0 0;
		color: #b8b8b8;
	}
	.profile p {
		margin: 0 0 4px;
		font:
			500 18px/26px Heebo,
			sans-serif;
		color: #b8b8b8;
	}
	.profile p:last-child {
		font:
			500 16px/24px Heebo,
			sans-serif;
		color: #e0e0e0;
	}
	.profile .avatar {
		border: 1px solid #424242;
		font:
			500 40px/50px Heebo,
			sans-serif;
	}

	.choice.chosen {
		border-color: #b59aff;
		background: #312b38;
	}
	.choice :global(.mg2-choice-field) {
		width: 20px;
		flex-shrink: 0;
	}
	.choice :global(.mg2-choice) {
		width: 20px;
		min-height: 22px;
		padding: 0;
		gap: 0;
	}

	.team-admin {
		display: grid;
		gap: 12px;
	}
	.team-banner {
		display: flex;
		gap: 8px;
		align-items: center;
		min-height: 52px;
		padding: 6px;
		background: #292929;
		border: 1px solid #424242;
		border-radius: 7px;
	}
	.team-banner span {
		font:
			400 16px/24px Heebo,
			sans-serif;
	}
	.admin-row {
		display: flex;
		align-items: center;
		width: 100%;
		min-height: 48px;
		padding: 12px;
		gap: 10px;
		border-radius: 10px;
		background: #292929;
		color: inherit;
		text-align: start;
	}
	.admin-row span {
		flex: 1;
		font:
			400 15px/22px Roboto,
			sans-serif;
	}
	.admin-row small {
		color: #9a9a9a;
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
	.team-admin h2 {
		margin: 12px 12px 0;
		color: #9a9a9a;
		font:
			500 13px/18px Roboto,
			sans-serif;
	}
	.thanks {
		display: grid;
		justify-items: center;
		gap: 14px;
		padding: 12px 0;
	}
	.thanks > span {
		width: 48px;
		height: 48px;
		display: grid;
		place-items: center;
		background: #292929;
		border-radius: 50%;
	}
	.thanks strong {
		font:
			500 16px/24px Heebo,
			sans-serif;
	}

	.key-row :global(.mg2-choice) {
		min-height: 20px;
		padding: 0;
		width: 20px;
		gap: 0;
	}
	.key-row :global(.mg2-choice > span:last-child) {
		display: none;
	}
	.source-row :global(.mg2-choice) {
		min-height: 24px;
		padding: 0;
		gap: 12px;
	}

	.key-table {
		width: 100%;
		font:
			400 13px/18px Roboto,
			sans-serif;
	}
	.key-row {
		display: grid;
		grid-template-columns: 32px minmax(0, 1fr) 98px 62px;
		align-items: center;
		gap: 16px;
		min-height: 44px;
		padding: 10px 12px;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
		overflow-wrap: normal;
	}
	.key-row > span:not(:first-child) {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.heading {
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	.source-row {
		display: flex;
		min-height: 44px;
		align-items: center;
		padding: 10px 8px;
		margin: 0 0 5px;
		border-radius: 7px;
		background: var(--mg-surface, #292929);
	}
	.source-actions {
		display: flex;
		gap: 10px;
		margin: 0 0 2px;
	}
	.source-actions :global(.mg2-button) {
		flex: 1;
		min-width: 0;
	}
	.fields,
	fieldset {
		display: grid;
		gap: 14px;
	}
	fieldset {
		padding: 0;
		border: 0;
	}
	.choice {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		padding: 15px 16px 14px;
		border: 1px solid var(--mg-line-subtle, #424242);
		border-radius: 12px;
		background: var(--mg-surface, #292929);
	}
	.choice span {
		display: grid;
		gap: 2px;
	}
	.choice strong {
		font:
			500 15px/22px Roboto,
			sans-serif;
	}
	.avatar {
		display: grid;
		place-items: center;
		border-radius: 50%;
		background: var(--mg-surface, #353535);
		width: 100px;
		height: 100px;
		font:
			500 36px/44px Roboto,
			sans-serif;
		margin: auto;
	}
	.avatar.small {
		width: 34px;
		height: 34px;
		font:
			500 12px/18px Roboto,
			sans-serif;
		margin: 0;
	}
	.profile {
		text-align: center;
		padding: 0 0 40px;
	}
	.secret {
		display: block;
		overflow-wrap: anywhere;
		user-select: text;
		padding: 12px;
		background: var(--mg-surface, #292929);
		border-radius: 8px;
	}
	p {
		overflow-wrap: anywhere;
	}
</style>
