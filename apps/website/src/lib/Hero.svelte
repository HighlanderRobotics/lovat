<script lang="ts">
	import { Button } from 'magnolia-ui-svelte';
	import { dashboardUrl } from '$lib/siteUrls';
</script>

<section class="hero" aria-labelledby="hero-heading">
	<div class="copy">
		<p class="season">2026 FIRST Robotics Competition</p>
		<h1 id="hero-heading">Scout REBUILT with Lovat.</h1>
		<p class="intro">
			Record fuel, feeding, and climbs in Lovat Collection. Bring your team’s reports into Dashboard
			to plan matches and build picklists.
		</p>
		<div class="actions">
			<Button variant="primary" element="a" href="/download">Get Started</Button>
			<Button variant="text-only-secondary" element="a" href={dashboardUrl()}>
				Open Dashboard
			</Button>
		</div>
	</div>

	<figure>
		<img
			src="/assets/img/2026/collection-teleop.png"
			alt="The REBUILT teleoperated scouting screen in Lovat Collection"
			width="2436"
			height="1125"
			fetchpriority="high"
		/>
		<figcaption>Lovat Collection during a REBUILT match</figcaption>
	</figure>
</section>

<style>
	.hero {
		display: grid;
		grid-template-columns: 0.83fr 1.17fr;
		align-items: center;
		gap: clamp(2rem, 5vw, 4.5rem);
		max-width: 76rem;
		margin: 0 auto;
		padding: clamp(3.25rem, 8vw, 8rem) clamp(1.5rem, 4vw, 3rem);
	}

	.season {
		color: var(--victory-purple);
		font-weight: 600;
		margin-bottom: 0.9rem;
	}

	h1 {
		font-size: clamp(2.9rem, 6vw, 5rem);
		font-weight: 550;
		letter-spacing: -0.045em;
		line-height: 1.02;
		margin: 0 0 1.15rem;
	}

	.intro {
		color: var(--body);
		max-width: 36ch;
		font-size: 1.12rem;
		line-height: 1.65;
		margin-bottom: 1.65rem;
	}

	.actions {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	figure {
		margin: 0;
		min-width: 0;
	}

	img {
		display: block;
		width: 100%;
		height: auto;
		border-radius: clamp(0.65rem, 2vw, 1.5rem);
		border: 1px solid var(--outline, #726983);
		box-shadow: 0 1.5rem 4rem #110d21;
	}

	figcaption {
		margin-top: 0.75rem;
		color: var(--body);
		font-size: 0.9rem;
	}

	@media (max-width: 760px) {
		.hero {
			grid-template-columns: 1fr;
		}
	}
</style>
