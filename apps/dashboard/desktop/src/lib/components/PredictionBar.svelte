<script lang="ts">
	const integer = (value: number | null) =>
		value !== null && Number.isFinite(value) ? String(Math.round(value)) : '—';
	let {
		red,
		blue,
		probability,
	}: { red: number | null; blue: number | null; probability: number | null } =
		$props();
	const valid = $derived(
		probability !== null &&
			Number.isFinite(probability) &&
			probability >= 0 &&
			probability <= 1,
	);
</script>

<div
	class="prediction-bar"
	class:unavailable={!valid}
	aria-label="Match prediction"
	style:--red-share={`${valid ? probability! * 100 : 50}%`}
>
	<span>{valid ? integer(probability! * 100) + '%' : '—'}</span>
	<strong>{integer(red)} - {integer(blue)}<small>Predicted</small></strong>
	<span>{valid ? integer((1 - probability!) * 100) + '%' : '—'}</span>
</div>

<style>
	.prediction-bar {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		height: 41px;
		border: 1px solid #6e6e6e;
		border-radius: 7px;
		display: grid;
		grid-template-columns: 1fr 2fr 1fr;
		align-items: center;
		text-align: center;
		color: #fff;
		background: #364077;
		font:
			500 20px/24px Heebo,
			sans-serif;
	}
	.prediction-bar:not(.unavailable)::before {
		content: '';
		position: absolute;
		inset: 0 auto 0 0;
		width: var(--red-share);
		z-index: -1;
		background: #793f3e;
	}
	.unavailable {
		background: #292929;
	}
	.prediction-bar strong {
		font:
			500 20px/20px Heebo,
			sans-serif;
	}
	.prediction-bar small {
		display: block;
		font:
			700 8px/10px Heebo,
			sans-serif;
		color: #ffffffb3;
	}
</style>
