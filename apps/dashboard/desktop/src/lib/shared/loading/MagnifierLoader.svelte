<script lang="ts">
	let { size = 96, tile = false }: { size?: number; tile?: boolean } = $props();
</script>

<svg
	class="magnifier-loader"
	class:tile
	width={size}
	height={size}
	viewBox="0 0 100 100"
	fill="none"
	aria-hidden="true"
>
	{#if tile}<rect class="bg" width="100" height="100" rx="22" />{/if}
	<g stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
		<circle
			class="lens"
			cx="42"
			cy="44"
			r="22"
			stroke-width="6"
			pathLength="1"
			transform="rotate(-135 42 44)"
		/>
		<path class="handle" d="M58 60 L77 79" stroke-width="8" pathLength="1" />
		<path
			class="trend"
			d="M29 55 L37 45 L45 52 L70 24"
			stroke-width="5"
			pathLength="1"
		/>
		<path
			class="arrow"
			d="M60 24 L70 24 L70 34"
			stroke-width="5"
			pathLength="1"
		/>
	</g>
</svg>

<style>
	.magnifier-loader {
		color: var(--primary, #b59aff);
		animation: fade 2.4s ease-in-out infinite;
	}
	.magnifier-loader.tile {
		color: #fff;
		animation: none;
	}
	.bg {
		fill: #3b2270;
	}
	.tile g {
		animation: fade 2.4s ease-in-out infinite;
	}
	g > path,
	g > circle {
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
		animation: 2.4s ease-in-out infinite;
	}
	.lens {
		animation-name: draw-lens;
	}
	.handle {
		animation-name: draw-handle;
	}
	.trend {
		animation-name: draw-trend;
	}
	.arrow {
		animation-name: draw-arrow;
	}
	@keyframes draw-lens {
		0% {
			stroke-dashoffset: 1;
		}
		30%,
		100% {
			stroke-dashoffset: 0;
		}
	}
	@keyframes draw-handle {
		0%,
		30% {
			stroke-dashoffset: 1;
		}
		42%,
		100% {
			stroke-dashoffset: 0;
		}
	}
	@keyframes draw-trend {
		0%,
		42% {
			stroke-dashoffset: 1;
		}
		64%,
		100% {
			stroke-dashoffset: 0;
		}
	}
	@keyframes draw-arrow {
		0%,
		64% {
			stroke-dashoffset: 1;
		}
		72%,
		100% {
			stroke-dashoffset: 0;
		}
	}
	@keyframes fade {
		0%,
		88% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.magnifier-loader,
		g,
		g > path,
		g > circle {
			animation: none;
			stroke-dashoffset: 0;
		}
	}
</style>
