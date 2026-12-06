<script lang="ts">
	import { Popover, Button } from '@highlanderrobotics/magnolia-svelte/v2';
	let open = $state(false);
	const rows = [
		{ icons: ['3fcc5'], text: '...nobody is assigned' },
		{ icons: ['4aa19'], text: '...one person is assigned' },
		{ icons: ['4aa19', '4aa19'], text: '...two people are assigned' },
		{
			icons: ['23808', '4aa19'],
			text: '...two people are assigned, but only one has submitted',
		},
		{
			icons: ['4aa19'],
			text: '...one person was assigned and they have submitted',
			filled: true,
		},
	];
</script>

<Popover bind:open title="How to read this table">
	{#snippet trigger(attributes)}<button
			{...attributes}
			class="legend-trigger"
			aria-label="Coverage legend"
			><img
				src="/design-assets/2f645.svg"
				width="18"
				height="18"
				alt=""
			/></button
		>{/snippet}
	<div class="legend-content">
		<p>This icon means...</p>
		{#each rows as row}<div class="legend-row">
				<span class="example" class:filled={row.filled}
					>{#each row.icons as icon}<img
							src={`/design-assets/${icon}.svg`}
							width="12"
							height="12"
							alt=""
						/>{/each}</span
				><span>{row.text}</span>
			</div>{/each}
	</div>
	{#snippet actions(close)}<Button variant="secondary" onclick={close}
			><img
				src="/design-assets/ef193.svg"
				width="20"
				height="20"
				alt=""
			/>Done</Button
		>{/snippet}
</Popover>

<style>
	.legend-trigger {
		position: relative;
		width: 18px;
		height: 18px;
		min-width: 18px;
		min-height: 18px;
		padding: 0;
		background: transparent;
		color: inherit;
	}
	.legend-trigger::before {
		content: '';
		position: absolute;
		inset: -10px;
	}
	.legend-content {
		display: grid;
		gap: 12px;
		width: 286px;
		font:
			400 11px/13px -apple-system,
			BlinkMacSystemFont,
			sans-serif;
		letter-spacing: 0.06px;
		color: #fff;
	}
	p {
		margin: 0;
	}
	.legend-row {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.example {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 40px;
		height: 22px;
		border: 1px solid #d9d9d9;
	}
	.example.filled {
		background: #793f3e;
	}
	.legend-row > span:last-child {
		flex: 1;
	}
	:global(.mg2-popover:has(.legend-content)) {
		box-sizing: border-box;
		width: 320px;
		max-width: calc(100vw - 32px);
		padding: 16px;
		gap: 12px;
		border-radius: 12px;
	}
	:global(.mg2-popover:has(.legend-content) h2) {
		font:
			500 17px/24px Roboto,
			sans-serif;
		margin: 0;
	}
</style>
