<script lang="ts">
	import type { DashboardLogin } from '@lovat/dashboard-core';
	import Welcome from '#lib/features/onboarding/Welcome.svelte';
	import {
		Button,
		Card,
		Icon as MagnoliaIcon,
		SearchField,
		TextField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import {
		editTeamEmail,
		getRegistrationStatus,
		getTeams,
		getUserProfile,
		joinTeamByCode,
		registerTeam,
		resendVerificationEmail,
		sendTeamCode,
		setNotOnTeam,
		setTeamWebsite,
		setUsername,
	} from '#lib/api/endpoints.ts';
	import { auth } from '#lib/auth/index.ts';
	import { pendingPitPreview } from '#lib/auth/pitPreviewReturn.ts';
	import Dialog from '#lib/components/Dialog.svelte';
	import ErrorView from '#lib/components/ErrorView.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Spinner from '#lib/components/Spinner.svelte';
	import { websiteBaseUrl } from '#lib/config.ts';
	import type { Team, LovatUserProfile } from '#lib/models/types.ts';
	import { prefs } from '#lib/storage.ts';
	import { toast } from '#lib/toast.svelte.ts';

	type Phase =
		| 'welcome'
		| 'loading'
		| 'username'
		| 'teamSelection'
		| 'registerTeamChoice'
		| 'teamEmail'
		| 'emailVerification'
		| 'teamWebsite'
		| 'teamVerification'
		| 'teamCode'
		| 'otherUserRegistering'
		| 'teamDataSettings'
		| 'error';

	let phase = $state<Phase>('loading');
	let team = $state<Team | null>(null);
	let teamEmail = $state<string | null>(null);
	let busy = $state(false);
	let signingIn = $state(false);
	let choseTeam = false;
	let error = $state<string | null>(null);
	let viewportWidth = $state(0);
	const desktop = $derived(viewportWidth >= 1000);
	let selectedTeam = $state<Team | null>(null);
	const desktopCopy: Record<Exclude<Phase, 'welcome'>, [string, string?]> = {
		loading: ['Signing in', 'Connecting to your Lovat account.'],
		username: [
			'Add your name',
			'Your teammates use this name to identify you.',
		],
		teamSelection: ['Join a team', 'Choose the workspace where you’ll scout.'],
		registerTeamChoice: [
			'Register this team?',
			'This team has not registered for Lovat yet.',
		],
		teamEmail: [
			'Add a team email',
			'This address will receive the verification message.',
		],
		emailVerification: [
			'Verify the team email',
			'Open the verification link sent to the team address.',
		],
		teamWebsite: [
			'Add your team website',
			'The team website helps verify registration.',
		],
		teamVerification: [
			'Team verification pending',
			'Check the registration status after the team is verified.',
		],
		teamCode: [
			'Enter your team code',
			'Ask your lead for the code for this workspace.',
		],
		otherUserRegistering: [
			'Team registration in progress',
			'Another teammate started this registration.',
		],
		teamDataSettings: [
			'Set up your data sources',
			'Choose whose reports appear in the Dashboard.',
		],
		error: ['Couldn’t load your account'],
	};
	const desktopBack: Partial<Record<Phase, () => void>> = {
		registerTeamChoice: () => {
			team = null;
			go('teamSelection');
		},
		teamEmail: () => go('registerTeamChoice'),
		emailVerification: () => go('teamSelection'),
	};

	function go(next: Phase) {
		error = null;
		busy = false;
		if (next === 'teamSelection') selectedTeam = null;
		phase = next;
	}

	async function init() {
		// Build-only visual fixtures; production always resolves the authenticated account.
		if (import.meta.env.VITE_DASHBOARD_MOCK === 'true') {
			const step = new URLSearchParams(location.search).get('step');
			team = { number: 8033, name: 'Highlander Robotics' };
			go(
				step === 'username' ||
					step === 'teamCode' ||
					step === 'teamDataSettings'
					? step
					: 'welcome',
			);
			return;
		}
		try {
			if (await auth.isAuthenticated()) {
				const profile = await getUserProfile();
				if (profile.team) await toRegistrationStatus(null, profile);
				else go('teamSelection');
			} else {
				go('welcome');
			}
		} catch {
			go('welcome');
		}
	}

	$effect(() => {
		untrack(init);
	});

	async function login(signup: boolean | DashboardLogin = false) {
		if (signingIn) return;
		signingIn = true;
		phase = 'loading';
		try {
			if (typeof signup !== 'boolean') {
				if (!(await auth.signIn(signup))) return;
			} else await auth.login(signup ? { screenHint: 'signup' } : {});
			await toRegistrationStatus(null);
		} catch (e) {
			go('welcome');
			error = e instanceof Error ? e.message : 'Sign-in failed';
		} finally {
			signingIn = false;
		}
	}

	/** Route to the step that matches the team's registration status. */
	async function toRegistrationStatus(
		t: Team | null,
		knownProfile?: LovatUserProfile,
	) {
		team = t;
		phase = 'loading';
		try {
			const profile = knownProfile ?? (await getUserProfile());
			team = t ?? profile.team ?? null;
			const status = team ? await getRegistrationStatus(team.number) : null;
			if (status?.teamEmail) teamEmail = status.teamEmail;
			if (profile.username == null) return go('username');
			if (!status) return go('teamSelection');
			switch (status.status) {
				case 'NOT_STARTED':
					return go('registerTeamChoice');
				case 'REGISTERED_OFF_TEAM':
					return go('teamCode');
				case 'PENDING_EMAIL_VERIFICATION':
					return go('emailVerification');
				case 'PENDING_WEBSITE':
					return go('teamWebsite');
				case 'PENDING_TEAM_VERIFICATION':
					return go('teamVerification');
				case 'REGISTERED_ON_TEAM':
					return choseTeam ? go('teamDataSettings') : complete();
				case 'PENDING':
					return go('otherUserRegistering');
				default:
					return go('error');
			}
		} catch (e) {
			go('error');
			error =
				e instanceof Error
					? e.message
					: 'Your account could not be loaded. Please retry.';
		}
	}

	async function attempt(fn: () => Promise<void>, message: string) {
		busy = true;
		error = null;
		try {
			await fn();
		} catch (e) {
			error =
				e instanceof Error && e.name === 'LovatAPIException'
					? e.message
					: message;
		} finally {
			busy = false;
		}
	}

	function complete() {
		prefs.setInt('onboardingVersion', 1);
		void goto(pendingPitPreview() ?? '/dashboard/home', {
			replace: true,
		});
	}

	// ── Field state ──
	let username = $state('');
	let email = $state('');
	let website = $state('');
	let code = $state('');

	// ── Team search (server-side filter, paged) ──
	let teamFilter = $state('');
	let teamResults = $state<Team[]>([]);
	let teamTotal = $state<number | null>(null);
	let teamTimer: ReturnType<typeof setTimeout>;

	async function searchTeams(reset = true) {
		const skip = reset ? 0 : teamResults.length;
		const filter = teamFilter;
		const page = await getTeams({ take: 50, skip, filter });
		if (filter !== teamFilter) return;
		teamResults = reset ? page.teams : [...teamResults, ...page.teams];
		teamTotal = page.total;
	}

	$effect(() => {
		if (phase !== 'teamSelection') return;
		void teamFilter;
		clearTimeout(teamTimer);
		teamTimer = setTimeout(
			() => untrack(() => void searchTeams().catch(() => (teamTotal = 0))),
			200,
		);
	});

	// ── Dialogs ──
	let changingEmail = $state(false);
	let changedEmail = $state('');
	let lostCode = $state(false);
	let codeSentTo = $state<string | null>(null);
	let codeSendFailed = $state(false);
</script>

{#snippet header(title: string, back?: () => void)}
	<div class="header">
		{#if back}<button class="icon-btn" aria-label="Back" onclick={back}
				><Icon name="arrow_back" /></button
			>{/if}
		<h1 class="setup-title">{title}</h1>
	</div>
{/snippet}

{#snippet next(label: string, disabled: boolean, run: () => void)}
	<!-- Pinned to the viewport so long lists never push it off screen. -->
	<div class="actions">
		{#if error}<p class="error" role="alert">{error}</p>{/if}
		{#if desktop}
			<Button disabled={disabled || busy} loading={busy} onclick={run}
				>{label}</Button
			>
		{:else}
			<button class="btn btn-filled" disabled={disabled || busy} onclick={run}
				>{busy ? '…' : label}</button
			>
		{/if}
	</div>
{/snippet}

<svelte:window bind:innerWidth={viewportWidth} />

{#snippet desktopHeader(step: Exclude<Phase, 'welcome'>)}
	<header class="desktop-heading">
		<div class="wordmark">Lovat</div>
		{#if desktopBack[step]}<div class="desktop-back">
				<Button variant="tertiary" onclick={desktopBack[step]}>
					{#snippet icon()}<MagnoliaIcon
							name="chevron-left"
							size={16}
						/>{/snippet}Back
				</Button>
			</div>{/if}
		<h1>{desktopCopy[step][0]} <MagnoliaIcon name="lock" size={16} /></h1>
		{#if desktopCopy[step][1]}<p>{desktopCopy[step][1]}</p>{/if}
	</header>
{/snippet}

<div
	class="onboarding"
	class:welcome-page={phase === 'welcome'}
	class:desktop-setup={desktop && phase !== 'welcome'}
>
	{#if desktop && phase !== 'welcome'}{@render desktopHeader(phase)}{/if}

	{#if phase === 'loading'}
		<div class="center fill"><Spinner /></div>
	{:else if phase === 'error'}
		{#if desktop}
			<Card class="desktop-error">
				{#if error}<p role="alert">{error}</p>{/if}
				<div class="actions">
					<Button variant="tertiary" onclick={() => go('welcome')}
						>Back to sign in</Button
					>
					<Button onclick={() => toRegistrationStatus(team)}>Retry</Button>
				</div>
			</Card>
		{:else}
			<ErrorView
				title="Couldn’t load your account"
				message={error}
				onRetry={() => toRegistrationStatus(team)}
			/>
			<button class="btn btn-text" onclick={() => go('welcome')}
				>Back to sign in</button
			>
		{/if}
	{:else if phase === 'welcome'}
		<Welcome onlogin={login} {error} busy={signingIn} />
	{:else if phase === 'username'}
		<form
			class="step"
			onsubmit={(e) => (
				e.preventDefault(),
				username &&
					attempt(
						async () => (await setUsername(username), go('teamSelection')),
						'Error setting username',
					)
			)}
		>
			{#if desktop}
				<!-- svelte-ignore a11y_autofocus -->
				<TextField
					label="Display name"
					bind:value={username}
					autocomplete="name"
					autofocus
				/>
			{:else}
				<div class="name-art">
					<img src="/design-assets/7a1ef.svg" alt="" />
				</div>
				<h1 class="setup-title centered">Add your name</h1>
				<!-- svelte-ignore a11y_autofocus -->
				<label class="field"
					><span class="sr-only">Username</span><input
						class="input filled"
						bind:value={username}
						autofocus
						autocapitalize="words"
					/></label
				>
				<p class="helper">
					e.g., a first name and last initial. Your teammates will use this to
					identify you.
				</p>
			{/if}
			{@render next(desktop ? 'Continue' : 'Next', !username, () =>
				attempt(
					async () => (await setUsername(username), go('teamSelection')),
					'Error setting username',
				),
			)}
		</form>
	{:else if phase === 'teamSelection'}
		<div class="step fill">
			{#if desktop}
				<!-- svelte-ignore a11y_autofocus -->
				<SearchField
					label="Search teams"
					placeholder="Search teams"
					bind:value={teamFilter}
					autofocus
				/>
			{:else}
				{@render header('Join a team')}
				<!-- svelte-ignore a11y_autofocus -->
				<input
					class="input filled"
					placeholder="Search"
					bind:value={teamFilter}
					autofocus
					aria-label="Search teams"
				/>
			{/if}
			<div class="results">
				{#if teamTotal === 0}
					<p class="title-large center" style="padding: 32px">No teams found</p>
				{:else if teamTotal === null}
					{#each [0, 1, 2, 3, 4, 5] as i (i)}<div
							class="skeleton"
							style="height: 56px; margin-bottom: 4px"
						></div>{/each}
				{:else}
					{#each teamResults as t (t.number)}
						<button
							class="list-item"
							class:is-selected={desktop && selectedTeam?.number === t.number}
							aria-pressed={desktop
								? selectedTeam?.number === t.number
								: undefined}
							onclick={() => {
								if (desktop) {
									selectedTeam = t;
									return;
								}
								choseTeam = true;
								void toRegistrationStatus(t);
							}}
						>
							<span class="grow"
								><span class="team-number">{t.number}</span><span
									class="team-name">{t.name}</span
								></span
							>
							<img
								src="/design-assets/f1686.svg"
								alt=""
								width="20"
								height="20"
							/>
						</button>
					{/each}
					{#if teamResults.length < teamTotal}
						<button
							class="btn btn-text btn-block"
							onclick={() => searchTeams(false)}>Load more</button
						>
					{/if}
				{/if}
			</div>
			{#if desktop && selectedTeam}<div class="desktop-summary">
					<span>Selected team</span><strong
						>{selectedTeam.number} · {selectedTeam.name}</strong
					>
				</div>{/if}
			<div class="actions">
				<button
					class="btn btn-tonal"
					disabled={busy}
					onclick={() =>
						attempt(async () => {
							await setNotOnTeam();
							team = null;
							go('teamDataSettings');
						}, 'Error setting not on team')}>Skip</button
				>
				{#if desktop}<Button
						disabled={!selectedTeam || busy}
						onclick={() => {
							if (!selectedTeam) return;
							choseTeam = true;
							void toRegistrationStatus(selectedTeam);
						}}>Join team</Button
					>{/if}
			</div>
		</div>
	{:else if phase === 'registerTeamChoice'}
		<div class="step fill">
			{@render header('', () => ((team = null), go('teamSelection')))}
			<span class="grow"></span>
			{#if desktop}
				<div class="desktop-summary">
					<span>Team</span><strong>{team?.number} · {team?.name}</strong>
				</div>
			{:else}
				<h2 class="headline-medium">Register<br />{team?.name}?</h2>
				<p>
					You are the first person on {team?.number} to sign up for Lovat. Would you
					like to register on behalf of your team? You should only do this if you're
					in charge of your team's scouting. You will only have to do this once.
				</p>
			{/if}
			<span class="grow"></span>
			<button class="btn btn-filled" onclick={() => go('teamEmail')}
				>{desktop ? 'Register team' : 'Register ' + team?.number}</button
			>
			<button
				class="btn btn-text"
				onclick={() => ((team = null), go('teamDataSettings'))}>Not now</button
			>
		</div>
	{:else if phase === 'teamEmail'}
		{@const valid = /^[a-zA-Z0-9.]+@[a-zA-Z0-9]+\.[a-zA-Z]+/.test(email)}
		<div class="step">
			{#if desktop}
				<!-- svelte-ignore a11y_autofocus -->
				<TextField
					label="Team email"
					type="email"
					bind:value={email}
					autocomplete="email"
					autofocus
					error={email && !valid ? 'Enter a valid email' : undefined}
				/>
			{:else}
				{@render header("Enter your team's email address", () =>
					go('registerTeamChoice'),
				)}
				<!-- svelte-ignore a11y_autofocus -->
				<label class="field"
					><span>Email</span><input
						class="input filled"
						type="email"
						bind:value={email}
						autofocus
						autocapitalize="none"
					/>
					{#if email && !valid}<span class="error-text"
							>Please enter a valid email</span
						>{/if}</label
				>
			{/if}
			{@render next(
				desktop ? 'Send verification' : 'Next',
				desktop ? !valid : !email,
				() =>
					attempt(async () => {
						await registerTeam(team!.number, email);
						teamEmail = email;
						go('emailVerification');
					}, 'Error setting email'),
			)}
		</div>
	{:else if phase === 'emailVerification'}
		<div class="step fill">
			{@render header('', () => go('teamSelection'))}
			<span class="grow"></span>
			{#if desktop}
				<div class="desktop-summary">
					<span>Sent to</span><strong>{teamEmail ?? 'Your team email'}</strong>
				</div>
			{:else}
				<h2 class="headline-medium">Check your team's inbox</h2>
				<p>
					We've sent an email to {teamEmail ?? 'your team'} with a link to verify
					that it belongs to your team.
				</p>
			{/if}
			<button
				class="btn btn-tonal"
				style="align-self: flex-start"
				onclick={() => ((changedEmail = ''), (changingEmail = true))}
				><Icon name="edit" /> Change address</button
			>
			<span class="grow"></span>
			{@render next(
				desktop ? 'Check verification' : "I've verified the email",
				false,
				() =>
					attempt(async () => {
						const status = await getRegistrationStatus(team!.number);
						if (status.status === 'PENDING_EMAIL_VERIFICATION')
							throw Object.assign(new Error("No, you haven't"), {
								name: 'LovatAPIException',
							});
						await toRegistrationStatus(team);
					}, "No, you haven't"),
			)}
			<button
				class="btn btn-text"
				onclick={() =>
					attempt(async () => {
						await resendVerificationEmail();
						toast.show('Email resent');
					}, 'Error resending email')}>Resend email</button
			>
		</div>
	{:else if phase === 'teamWebsite'}
		<div class="step">
			{#if desktop}
				<!-- svelte-ignore a11y_autofocus -->
				<TextField
					label="Website"
					type="url"
					bind:value={website}
					autocomplete="url"
					autofocus
				/>
			{:else}
				{@render header("Enter your team's website")}
				<!-- svelte-ignore a11y_autofocus -->
				<label class="field"
					><span>Website</span><input
						class="input filled"
						type="url"
						bind:value={website}
						autofocus
						autocapitalize="none"
					/><span class="helper-text">We'll use this to verify your team.</span
					></label
				>
			{/if}
			{@render next(desktop ? 'Continue' : 'Next', !website, () =>
				attempt(
					async () => (
						await setTeamWebsite(website),
						await toRegistrationStatus(team)
					),
					'Error setting website',
				),
			)}
		</div>
	{:else if phase === 'teamVerification'}
		<div class="step fill center-col">
			{#if desktop}
				<div class="desktop-summary">
					<span>Status</span><strong>Pending verification</strong>
				</div>
				{@render next(
					'Check status',
					false,
					() => void toRegistrationStatus(team),
				)}
			{:else}
				<img src="/images/awaiting_verification.png" alt="" class="art" />
				<h2 class="headline-medium">Awaiting verification</h2>
				<p>
					Please wait while we verify your team. We'll send updates to {teamEmail}.
					If we don't verify you soon, get help at {websiteBaseUrl}/support/.
				</p>
			{/if}
		</div>
	{:else if phase === 'teamCode'}
		<div class="step">
			{#if desktop}
				<!-- svelte-ignore a11y_autofocus -->
				<TextField
					label="Team code"
					bind:value={code}
					oninput={() => (code = code.toUpperCase())}
					autofocus
					autocapitalize="characters"
					autocomplete="off"
					spellcheck="false"
				/>
			{:else}
				{@render header('Enter your team code')}
				<!-- svelte-ignore a11y_autofocus -->
				<label class="field"
					><span class="sr-only">Code</span><input
						class="input filled code"
						bind:value={code}
						oninput={() => (code = code.toUpperCase())}
						autofocus
						autocapitalize="characters"
						autocomplete="off"
						spellcheck="false"
					/></label
				>
				<p class="helper">
					{team?.number} already uses Lovat and has a code used to invite members.
					Try asking around.
				</p>
			{/if}
			{@render next(desktop ? 'Join team' : 'Submit', !code, () =>
				attempt(async () => {
					if (!(await joinTeamByCode(team!.number, code)))
						throw Object.assign(new Error('Invalid code'), {
							name: 'LovatAPIException',
						});
					await toRegistrationStatus(team);
				}, 'Error joining team'),
			)}
			<button
				class="btn btn-text"
				onclick={() => (
					(codeSentTo = null),
					(codeSendFailed = false),
					(lostCode = true)
				)}>I don’t have a team code</button
			>
		</div>
	{:else if phase === 'otherUserRegistering'}
		<div class="step fill">
			<span class="grow"></span>
			{#if desktop}
				<div class="desktop-summary">
					<span>Team</span><strong>{team?.number} · {team?.name}</strong>
				</div>
				{@render next(
					'Refresh status',
					false,
					() => void toRegistrationStatus(team),
				)}
			{:else}
				<h2 class="headline-medium">Another user is registering</h2>
				<p>
					Another user is currently registering this team. Please wait for them
					to finish.
				</p>
				<span class="grow"></span>
				<button class="btn btn-filled" onclick={() => go('teamSelection')}
					>Back</button
				>
			{/if}
		</div>
	{:else if phase === 'teamDataSettings'}
		<div class="step fill">
			{#if desktop}
				<p class="desktop-data-note">
					You can set your report sources from Dashboard settings.
				</p>
			{:else}
				<div class="setup-copy">
					<h1 class="setup-title">Customize your data</h1>
					<p class="helper">
						By default, Lovat sources the data displayed here from all scouters
						from all teams and tournaments. This can be changed at any time in
						settings.
					</p>
				</div>
			{/if}
			{@render next(desktop ? 'Open Dashboard' : 'Got it', false, complete)}
		</div>
	{/if}
</div>

<Dialog bind:open={changingEmail} title="Change team email">
	<label class="field"
		><span>Email</span><input
			class="input filled"
			type="email"
			bind:value={changedEmail}
		/></label
	>
	{#if error}<p class="error">{error}</p>{/if}
	{#snippet actions()}
		<button
			class="btn btn-text"
			disabled={busy}
			onclick={() => (changingEmail = false)}>Cancel</button
		>
		<button
			class="btn btn-text"
			disabled={busy || !changedEmail}
			onclick={() =>
				attempt(async () => {
					await editTeamEmail(changedEmail);
					changingEmail = false;
					await toRegistrationStatus(team);
				}, 'Error changing email')}>Submit</button
		>
	{/snippet}
</Dialog>

<Dialog
	bind:open={lostCode}
	title={codeSentTo
		? 'Code sent'
		: codeSendFailed
			? 'An error occured'
			: "Where do I find my team's code?"}
>
	{#if codeSentTo}
		<p style="margin: 0">
			We sent your team's code to {codeSentTo}. If you're still unable to get
			access, please let us know.
		</p>
	{:else}
		<p style="margin: 0">
			{codeSendFailed
				? "We weren't able to send your team's code."
				: "Your team already uses Lovat and has a 6-character code used to invite members. You can try asking your scouting leadership for it, or we can send it to your team's email."}
		</p>
	{/if}
	{#snippet actions()}
		{#if codeSentTo || codeSendFailed}<a
				class="btn btn-text"
				href="{websiteBaseUrl}/support"
				target="_blank"
				rel="noreferrer">Get support</a
			>{/if}
		<button class="btn btn-text" onclick={() => (lostCode = false)}
			>{codeSentTo ? 'Done' : 'Cancel'}</button
		>
		{#if !codeSentTo}
			<button
				class="btn btn-filled"
				disabled={busy}
				onclick={async () => {
					busy = true;
					try {
						codeSentTo = await sendTeamCode(team!.number);
						codeSendFailed = false;
					} catch {
						codeSendFailed = true;
					} finally {
						busy = false;
					}
				}}
				>{busy
					? 'Sending...'
					: codeSendFailed
						? 'Try again'
						: 'Send us the code'}</button
			>
		{/if}
	{/snippet}
</Dialog>

<style>
	.onboarding {
		height: 100dvh;
		min-height: 0;
		display: flex;
		flex-direction: column;
		max-width: 393px;
		margin: 0 auto;
		padding: calc(26px + var(--safe-top)) 26px max(26px, var(--safe-bottom));
		background: #1f1f1f;
		color: #e0e0e0;
		overflow: auto;
		font:
			400 16px/24px Heebo,
			sans-serif;
	}
	.onboarding.welcome-page {
		padding: 0;
		width: 100%;
	}
	.fill {
		flex: 1;
		min-height: 0;
	}
	.step {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
		gap: 7px;
	}
	.header {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.setup-title {
		margin: 0;
		font:
			500 30px/40px Heebo,
			sans-serif;
	}
	.setup-copy {
		display: grid;
		gap: 7px;
	}
	.centered {
		text-align: center;
		margin-bottom: 7px;
	}
	.name-art {
		display: flex;
		justify-content: center;
		padding: 14px 0;
		margin-bottom: 7px;
	}
	.name-art img {
		width: 221.5px;
		height: 69.207px;
	}
	.helper {
		margin: 0;
		color: #b8b8b8;
		font:
			400 16px/24px Heebo,
			sans-serif;
	}
	.field {
		gap: 0;
	}
	.input {
		width: 100%;
		height: 44px;
		min-height: 44px;
		background: #292929;
		border: 2px solid #585858;
		border-radius: 7px;
		padding: 8px 12px;
		color: #ccc;
		font:
			400 16px/24px Heebo,
			sans-serif;
	}
	.results {
		flex: 1;
		overflow: auto;
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding-top: 9px;
	}
	.list-item {
		flex-shrink: 0;
		min-height: 76px;
		padding: 10px 14px;
		background: #292929;
		border-radius: 7px;
		gap: 14px;
	}
	.list-item .grow {
		display: grid;
		text-align: start;
	}
	.team-number {
		font:
			500 20px/32px Heebo,
			sans-serif;
	}
	.team-name {
		color: #b8b8b8;
		font:
			400 16px/24px Heebo,
			sans-serif;
	}
	.center-col {
		align-items: center;
		justify-content: center;
		text-align: center;
	}
	.art {
		max-width: 80%;
	}
	.code {
		font-family: Heebo, sans-serif;
		letter-spacing: 0;
	}
	.actions {
		margin-top: auto;
		flex-shrink: 0;
		display: flex;
		flex-direction: column;
		gap: 7px;
		padding-top: 20px;
		background: #1f1f1f;
	}
	.btn {
		min-height: 44px;
		width: 100%;
		border-radius: 7px;
		padding: 10px 20px;
		font:
			500 16px/24px Heebo,
			sans-serif;
	}
	.btn-filled {
		background: #b59aff;
		color: #1f1f1f;
	}
	.btn-tonal {
		background: #424242;
		color: #e0e0e0;
	}
	.btn-text {
		color: #b59aff;
	}
	.error {
		color: var(--error);
		margin: 0;
	}
	p {
		margin: 0;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	@media (min-width: 1000px) {
		.onboarding.welcome-page {
			max-width: none;
		}
		.onboarding.desktop-setup {
			max-width: none;
			padding: clamp(36px, 16.44vh, 142px) 24px 36px;
			align-items: center;
			gap: 18px;
			background: #171717;
			font-family: Roboto, sans-serif;
		}
		.desktop-setup > :is(.desktop-heading, .step, .fill),
		.desktop-setup > :global(.desktop-error) {
			width: min(100%, 550px);
		}
		.desktop-heading {
			flex: none;
			position: relative;
			display: grid;
			align-content: start;
			gap: 3px;
		}
		.wordmark {
			margin-bottom: 15px;
			color: var(--mg-purple, #b59aff);
			font:
				500 24px / 31px Roboto,
				sans-serif;
		}
		.desktop-heading h1 {
			display: flex;
			align-items: center;
			gap: 9px;
			margin: 0;
			font:
				600 28px / 36px Roboto,
				sans-serif;
		}
		.desktop-heading h1 :global(svg),
		.desktop-heading p,
		.desktop-summary span,
		.desktop-data-note {
			color: var(--mg-text-muted, #b8b8b8);
			font-size: 14px;
		}
		.desktop-back {
			position: absolute;
			inset: -40px auto auto 0;
		}
		.desktop-setup > .step,
		.desktop-setup > .center {
			flex: none;
			gap: 10px;
			padding: 16px;
			background: var(--mg-surface-1, #202020);
			border: 1px solid var(--mg-line-subtle, #353535);
			border-radius: 8px;
		}
		.desktop-setup .center-col {
			text-align: left;
			align-items: stretch;
		}
		.desktop-setup :is(.header, .step > .grow) {
			display: none;
		}
		.desktop-setup .actions {
			flex-direction: row;
			flex-wrap: wrap;
			justify-content: flex-end;
			align-items: center;
			gap: 8px;
			padding-top: 2px;
			background: transparent;
		}
		.desktop-setup .actions .error {
			flex-basis: 100%;
		}
		.desktop-setup .btn {
			width: fit-content;
			min-height: 36px;
			padding-block: 6px;
		}
		.desktop-setup .results {
			flex: none;
			max-block-size: min(42dvh, 410px);
			gap: 4px;
			padding-top: 0;
		}
		.desktop-setup .list-item {
			min-height: 45px;
			margin: 0;
			padding: 8px 12px;
			background: #242424;
			outline: 1px solid transparent;
			outline-offset: -1px;
		}
		.desktop-setup .list-item:hover {
			background: #303030;
		}
		.desktop-setup .list-item.is-selected {
			outline-color: #b59aff;
		}
		.desktop-setup .list-item .grow {
			display: flex;
			min-width: 0;
			align-items: baseline;
			gap: 8px;
		}
		.desktop-setup .team-number {
			font:
				600 15px / 23px Roboto,
				sans-serif;
		}
		.desktop-setup .team-name {
			font:
				400 14px / 22px Roboto,
				sans-serif;
			overflow: hidden;
			white-space: nowrap;
			text-overflow: ellipsis;
		}
		.desktop-summary {
			display: grid;
			gap: 2px;
		}
		.desktop-summary strong {
			font-weight: 500;
		}
	}
</style>
