<script lang="ts">
	import type { DashboardLogin } from '@lovat/dashboard-core';
	import { loginPilot } from '#lib/auth/index.ts';
	import { Button, TextField } from '@highlanderrobotics/magnolia-svelte/v2';
	let {
		onlogin,
		error = null,
		busy = false,
	}: {
		onlogin: (signup?: boolean | DashboardLogin) => void;
		error?: string | null;
		busy?: boolean;
	} = $props();
	let emailMode = $state(false);
	let email = $state('');
	let password = $state('');
	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!busy && email.trim() && password) {
			onlogin({ provider: 'email', email, password });
			password = '';
		}
	}
</script>

<section class="welcome-screen" class:pilot={loginPilot}>
	<div class="art" aria-hidden="true"></div>
	<div class="content">
		<h1>
			<span class="intro">{emailMode ? 'Lovat Dashboard' : 'Welcome to'}</span
			><span class="title-text"
				>{emailMode ? 'Sign in with email' : 'Lovat Dashboard'}</span
			>
		</h1>
		<div class="actions">
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			{#if loginPilot}
				{#if emailMode}
					<form onsubmit={submit}>
						<TextField
							label="Email"
							type="email"
							bind:value={email}
							autocomplete="email"
							required
							disabled={busy}
						/>
						<TextField
							label="Password"
							type="password"
							bind:value={password}
							autocomplete="current-password"
							required
							disabled={busy}
						/>
						<Button type="submit" disabled={busy || !email.trim() || !password}
							>Sign in</Button
						>
						<Button
							type="button"
							variant="tertiary"
							disabled={busy}
							onclick={() => {
								password = '';
								emailMode = false;
							}}>Other sign-in options</Button
						>
					</form>
				{:else}
					<Button
						disabled={busy}
						onclick={() => onlogin({ provider: 'google' })}
						>Continue with Google</Button
					>
					<Button
						variant="secondary"
						disabled={busy}
						onclick={() => onlogin({ provider: 'apple' })}
						>Continue with Apple</Button
					>
					<Button
						variant="tertiary"
						disabled={busy}
						onclick={() => (emailMode = true)}>Continue with email</Button
					>
				{/if}
			{:else}
				<Button disabled={busy} onclick={() => onlogin(true)}
					>Create an account</Button
				><Button
					class="sign-in"
					variant="tertiary"
					disabled={busy}
					onclick={() => onlogin(false)}>Sign in</Button
				>
			{/if}
		</div>
	</div>
</section>

<style>
	.welcome-screen {
		position: relative;
		flex: 1;
		min-height: 100dvh;
		width: 100%;
		overflow: hidden;
		background: #1f1f1f;
		color: #e0e0e0;
	}
	.art {
		position: absolute;
		top: 0;
		left: 50%;
		transform: translateX(-50%);
		width: 612px;
		height: 612px;
		background:
			linear-gradient(180deg, transparent, #1f1f1f),
			url('/design-assets/7b1a5.png') center/cover;
	}
	.content {
		position: relative;
		min-height: 100dvh;
		padding: 26px;
		display: flex;
		flex-direction: column;

		padding-bottom: max(26px, env(safe-area-inset-bottom));
	}
	h1 {
		font:
			500 40px/50px Heebo,
			sans-serif;
		margin: 0;
		position: absolute;
		left: 26px;
		right: 26px;
		top: 54%;
		font-size: clamp(30px, 10.18vw, 40px);
		white-space: nowrap;
	}
	.intro {
		display: block;
		font:
			500 24px/32px Heebo,
			sans-serif;
		color: #b8b8b8;
	}
	.title-text {
		display: block;
		line-height: 50px;
		margin-top: 6px;
	}
	.actions :global(.sign-in) {
		color: #b59aff;
	}
	.actions {
		position: absolute;
		left: 26px;
		right: 26px;
		bottom: max(18px, env(safe-area-inset-bottom));
		display: grid;
		gap: 7px;
	}
	.actions :global(.mg2-button) {
		min-height: 44px;
		border-radius: 7px;
		font:
			500 16px/24px Heebo,
			sans-serif;
		padding: 10px 20px;
	}
	.error {
		white-space: normal;
		color: #ffb4ab;
		font:
			400 14px/20px Roboto,
			sans-serif;
		margin: 0 0 8px;
	}
	@media (min-width: 1000px) {
		.art {
			width: min(1300px, 90.28vw);
			height: auto;
			aspect-ratio: 1;
			left: 18.75%;
			top: -28.35vh;
			transform: none;
		}
		.content {
			background: linear-gradient(
				90deg,
				#1f1f1f 9%,
				rgb(31 31 31 / 98%) 20%,
				rgb(31 31 31 / 78%) 39%,
				transparent 63%
			);
		}
		h1 {
			left: clamp(48px, 9.17vw, 132px);
			right: auto;
			top: 43.5%;
			font-size: clamp(42px, 4.03vw, 58px);
		}
		.intro {
			font-size: clamp(26px, 2.42vw, 35px);
			line-height: 1.32;
		}
		.title-text {
			line-height: 1.25;
			margin-top: 0;
		}
		.actions {
			left: clamp(48px, 9.17vw, 132px);
			right: auto;
			width: 341px;
			bottom: 9.38vh;
		}
	}
	@media (min-width: 1000px) and (max-height: 540px) {
		h1 {
			top: 28%;
		}
		.actions {
			bottom: 18px;
		}
	}
	.pilot .content {
		justify-content: center;
		gap: 32px;
		padding-inline: clamp(24px, 9vw, 132px);
	}
	.pilot h1,
	.pilot .actions {
		position: static;
		white-space: normal;
	}
	.pilot .actions,
	.pilot form {
		display: grid;
		gap: 12px;
		width: min(100%, 360px);
	}
	@media (max-width: 999px) {
		.pilot .content {
			justify-content: flex-end;
			padding: 26px;
			align-items: center;
		}
		.pilot h1 {
			width: min(100%, 360px);
			font-size: 32px;
		}
	}
</style>
