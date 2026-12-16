<script lang="ts">
	let {
		segments,
		form = false,
	}: {
		segments: { id: string; label: string; percent: number }[];
		form?: boolean;
	} = $props();
	const shown = $derived(segments.filter((segment) => segment.percent > 0));
	const largest = $derived(
		shown.reduce<(typeof shown)[number] | undefined>(
			(current, segment) =>
				!current || segment.percent > current.percent ? segment : current,
			undefined,
		),
	);
</script>

{#if shown.length}
	<ul class:form>
		{#each shown as segment (segment.id)}
			<li
				class:accent={segment.id === (form ? segments[0]?.id : largest?.id)}
				style:flex-grow={segment.percent}
			>
				<strong>{Math.round(segment.percent)}%</strong><span
					>{segment.label}</span
				>
			</li>
		{/each}
	</ul>
{/if}

<style>
	ul {
		list-style: none;
		display: flex;
		margin: 0;
		padding: 0;
		overflow: auto;
	}
	li {
		flex-basis: 0;
		min-width: 72px;
		background: #424242;
		color: #e0e0e0;
		padding: 6px 9px;
		display: grid;
		gap: 2px;
		line-height: 17px;
	}
	li + li {
		border-inline-start: 1px solid #292929;
	}
	li.accent {
		background: #b59aff;
		color: #1f1f1f;
	}
	ul.form {
		width: 100%;
		gap: 2px;
		background: #2d2d2d;
	}
	ul.form li {
		box-sizing: border-box;
		min-width: min(56px, 100%);
		border: 0;
		padding: 7px 12px;
		line-height: normal;
	}
	ul.form strong {
		font-size: 16px;
	}
	ul.form span {
		font-size: 14px;
		overflow-wrap: anywhere;
	}
	li span {
		font-size: 13px;
		overflow-wrap: normal;
	}
	li strong {
		font-size: 15px;
		font-weight: 500;
	}
</style>
