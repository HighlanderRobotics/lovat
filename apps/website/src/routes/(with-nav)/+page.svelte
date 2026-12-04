<script lang="ts">
	import { dashboardUrl, learnUrl, websiteUrl } from '$lib/siteUrls';
	import Hero from '$lib/Hero.svelte';

	const title = 'Lovat | Scouting for REBUILT';
	const description =
		'Scout the 2026 FIRST Robotics Competition game with Lovat Collection and plan matches in Lovat Dashboard.';
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<meta property="og:type" content="website" />
	<meta property="og:url" content={`${websiteUrl()}/`} />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:image" content={`${websiteUrl()}/assets/img/2026/collection-teleop.png`} />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<main>
	<Hero />

	<section class="products" aria-label="Lovat apps">
		<article>
			<h2>Lovat Collection</h2>
			<p>
				Scout autonomous paths, fuel, feeding, and climbs. Save reports offline and sync when you’re
				back online, or share them by QR code.
			</p>
			<a href="/collection">Collection guide</a>
		</article>
		<article>
			<h2>Lovat Dashboard</h2>
			<p>
				Compare teams, review auto paths, predict match outcomes, and share picklists. Scouting
				leads can register their team and share a join code with scouts.
			</p>
			<a href={dashboardUrl()}>Open Dashboard</a>
		</article>
	</section>

	<section class="practice" aria-labelledby="practice-heading">
		<img
			src="/assets/img/2026/collection-pre-match.png"
			alt="A scout selects their team’s starting location in Lovat Collection"
			width="2436"
			height="1125"
			loading="lazy"
		/>
		<div>
			<h2 id="practice-heading">Practice before the event</h2>
			<p>Scout a REBUILT match together and compare your reports after the exercise.</p>
			<div class="links">
				<a href="/training/start">Start training</a>
				<a href={`${learnUrl()}/guides/welcome`}>Read the guides</a>
			</div>
		</div>
	</section>
</main>

<style>
	.products,
	.practice {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: clamp(1rem, 4vw, 2rem);
		align-items: stretch;
		max-width: 76rem;
		margin: 0 auto;
		padding: 0 clamp(1.5rem, 4vw, 3rem);
	}

	.products article {
		border: 1px solid var(--outline, #726983);
		border-radius: 1.2rem;
		background: var(--secondary-container);
		padding: clamp(1.4rem, 4vw, 2.6rem);
	}

	h2 {
		font-size: clamp(1.6rem, 4vw, 2.4rem);
		font-weight: 550;
		line-height: 1.16;
	}

	p {
		line-height: 1.65;
		margin: 0.75rem 0 1rem;
		color: var(--body);
	}

	a {
		color: var(--victory-purple);
		font-weight: 600;
		text-underline-offset: 0.2em;
	}

	.practice {
		align-items: center;
		gap: clamp(1.5rem, 6vw, 5rem);
		margin-top: clamp(3rem, 8vw, 6rem);
		margin-bottom: clamp(3rem, 8vw, 6rem);
	}

	.practice img {
		width: 100%;
		height: auto;
		border: 1px solid var(--outline, #726983);
		border-radius: 0.9rem;
	}

	.links {
		display: flex;
		gap: 1rem;
		flex-wrap: wrap;
	}

	@media (max-width: 680px) {
		.products,
		.practice {
			grid-template-columns: 1fr;
		}

		.practice img {
			order: 1;
		}
	}
</style>
