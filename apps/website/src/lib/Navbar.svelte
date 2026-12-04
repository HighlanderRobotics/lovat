<script>
	import { learnUrl } from '$lib/siteUrls';
	import { onNavigate } from '$app/navigation';
	import { Button, DensityProvider, Icon } from 'magnolia-ui-svelte';

	let expanded = false;

	onNavigate(() => {
		expanded = false;
	});

	export let hasBanner = false;
	export let training = false;
</script>

<div class="column">
	<nav>
		<div class="brand">
			<a href="https://frc8033.com/" target="_blank" rel="noopener noreferrer">
				<img
					src={training ? '/assets/training/logo.png' : '/assets/img/logo.png'}
					alt="8033"
					class:training-logo={training}
				/>
			</a>
			<a class="main-title" href="/">Lovat</a>
		</div>
		<button
			class="menu-button"
			aria-label="Navigation menu"
			aria-expanded={expanded}
			on:click={() => (expanded = !expanded)}
		>
			<Icon icon="menu" />
		</button>
		<DensityProvider density="compact">
			<div class="actions" class:expanded>
				{#if training}
					<Button variant="text-only-secondary" element="a" href="/about">About</Button>
					<Button variant="text-only-secondary" element="a" href="/contact">Contact</Button>
					<Button variant="secondary" element="a" href="/contact">Join the waitlist</Button>
				{:else}
					<Button variant="text-only-secondary" element="a" href={`${learnUrl()}/guides/welcome`}
						>Learn</Button
					>
					<Button variant="text-only-secondary" element="a" href="/training/start">Training</Button>
					<Button variant="text-only-secondary" element="a" href="/about">About</Button>
					<Button variant="text-only-secondary" element="a" href="/blog">Blog</Button>
					<Button variant="text-only-secondary" element="a" href="/changelog">Changelog</Button>
					<Button variant="text-only-secondary" element="a" href="/contact">Contact</Button>
					<Button variant="secondary" element="a" href="/download">Get Started</Button>
				{/if}
			</div>
		</DensityProvider>
	</nav>

	{#if hasBanner}
		<div class="secondary-container">
			<div class="banner-box">
				<p>Lovat 2026 has been released!</p>
				<a href="/blog" class="stayupdated">Visit the Lovat Blog</a>
			</div>
		</div>
	{/if}
</div>

<style>
	.training-logo {
		opacity: 0.9;
	}
	div.secondary-container {
		background-color: var(--secondary-container);
	}
	div.banner-box {
		display: flex;
		font-size: 16px;
		font-weight: 400;
		flex-direction: row;
		max-width: 1000px;
		margin: 0 auto;
		padding: 10px 24px;
		justify-content: space-between;
	}
	img {
		width: 93px;
		height: 27px;
	}
	div.column {
		display: flex;
		flex-direction: column;
		position: sticky;
		top: 0;
		left: 0;
		right: 0;
		z-index: 50;
	}
	nav {
		display: flex;
		position: relative;

		width: 100%;
		justify-content: space-between;
		align-items: center;

		padding: 16px;

		background-color: var(--background);
		height: 65px;
	}
	.actions {
		display: flex;
		align-items: center;
		gap: 0.45rem;
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 1rem;
	}

	.main-title {
		color: var(--victory-purple);
		font-size: 30px;
		font-style: normal;
		font-weight: 500;
		line-height: normal;
		text-decoration: none;
	}

	.menu-button {
		appearance: none;
		border: none;
		background-color: transparent;
		cursor: pointer;

		display: none;

		position: absolute;
		right: 15px;
		top: 50%;
		transform: translateY(-50%);
	}
	a.stayupdated {
		display: flex;
		align-items: center;
		text-underline-offset: 0.2em;
		color: var(--victory-purple);

		font-size: 15px;
		font-style: normal;
		font-weight: 500;
		line-height: normal;
	}
	a:visited {
		color: var(--victory-purple);
	}

	@media (max-width: 980px) {
		.menu-button {
			display: block;
		}

		.actions {
			position: fixed;
			left: 0;
			right: 0;
			top: 0;

			flex-direction: column;
			gap: 5px;
			align-items: start;
			background-color: var(--background);
			padding: 10px;
			margin-top: 65px;

			visibility: hidden;
			opacity: 0%;
			transition: 0.2s;
			transform: translateY(-10%);
		}

		.actions.expanded {
			opacity: 100%;
			visibility: visible;
			transform: translateY(0%);
		}
		div.banner-box {
			flex-direction: column;
		}
	}
</style>
