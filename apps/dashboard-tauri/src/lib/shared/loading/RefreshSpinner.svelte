<div class="refresh-spinner" role="status" aria-label="Refreshing">
	<img src="/design-assets/75eef.svg" width="18" height="18" alt="" />
</div>

<style>
	.refresh-spinner {
		display: grid;
		place-items: center;
		height: 30px;
	}
	img {
		animation: spin 720ms linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		img {
			animation: none;
		}
	}
</style>
