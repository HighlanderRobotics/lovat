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
		height: 41px;
		border: 1px solid #6e6e6e;
		border-radius: 7px;
		display: grid;
		grid-template-columns: 1fr 2fr 1fr;
		align-items: center;
		text-align: center;
		color: #fff;
		background: linear-gradient(
			90deg,
			#793f3e 0%,
			#793f3e var(--red-share),
			#364077 var(--red-share),
			#364077 100%
		);
		font:
			500 20px/24px Heebo,
			sans-serif;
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
