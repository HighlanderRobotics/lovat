<script lang="ts">
	let { facts }: { facts: { label: string; value: string | number }[] } =
		$props();
</script>

<dl>
	{#each facts as fact (fact.label)}
		<div>
			<dt>{fact.label}</dt>
			<dd>{fact.value}</dd>
		</div>
	{/each}
</dl>

<style>
	dl {
		display: grid;
		margin: 0 0 12px;
	}
	dl > div {
		padding: 10px 0;
		border-bottom: 1px solid var(--mg-line-subtle, #424242);
	}
	dl > div:first-child {
		padding-top: 0;
	}
	dl > div:last-child {
		border: 0;
		padding-bottom: 0;
	}
	dt {
		color: var(--mg-fg-secondary, #b7b7b7);
		font-size: 13px;
	}
	dd {
		margin: 4px 0 0;
		overflow-wrap: anywhere;
	}
</style>
