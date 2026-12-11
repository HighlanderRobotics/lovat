<script lang="ts">
	import { Toast } from '@highlanderrobotics/magnolia-svelte/v2';
	import { toast } from '#lib/toast.svelte.ts';
</script>

{#if toast.current}
	{@const current = toast.current}
	{#key current.id}
		<div class="toast-host">
			<Toast
				open
				message={[current.message, current.detail].filter(Boolean).join(' ')}
				tone={current.tone === 'error' ? 'danger' : 'neutral'}
				actionLabel={current.action?.label}
				duration={0}
				onaction={() => current.action?.run()}
				ondismiss={() => {
					if (toast.current?.id === current.id) toast.dismiss();
				}}
			/>
		</div>
	{/key}
{/if}

<style>
	.toast-host {
		position: fixed;
		inset: auto 16px calc(72px + var(--safe-bottom)) 16px;
		max-width: 361px;
		margin-inline: auto;
		z-index: 100;
	}
</style>
