<script lang="ts">
	import { Button } from '@highlanderrobotics/magnolia-svelte/v2';
	let { onlogin }: { onlogin: () => void } = $props();
</script>

<section class="welcome-screen">
	<div class="art" aria-hidden="true"></div>
	<div class="content">
		<h1><span>Welcome to</span>Lovat Dashboard</h1>
		<div class="actions">
			<Button onclick={onlogin}>Create an account</Button><Button
				variant="tertiary"
				onclick={onlogin}>Sign in</Button
			>
		</div>
	</div>
</section>

<style>
	.welcome-screen {
		position: relative;
		flex: 1;
		min-height: 100%;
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
		justify-content: flex-end;
		gap: clamp(40px, 18vh, 150px);
		padding-bottom: max(26px, env(safe-area-inset-bottom));
	}
	h1 {
		font:
			500 40px/50px Heebo,
			sans-serif;
		margin: 0;
	}
	h1 span {
		display: block;
		font:
			500 24px/32px Heebo,
			sans-serif;
		color: #b8b8b8;
	}
	.actions {
		display: grid;
		gap: 7px;
	}
	@media (max-height: 640px) {
		.content {
			gap: 36px;
			padding-top: 48vh;
		}
	}
</style>
