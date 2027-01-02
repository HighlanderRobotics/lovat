<script lang="ts">
	import { Toast, Button } from '@highlanderrobotics/magnolia-svelte/v2';
	import Icon from '#lib/components/Icon.svelte';
	import { toast } from '#lib/toast.svelte.ts';
</script>

{#if toast.current}
	{@const current = toast.current}
	{#key current.id}
		<div class="toast-host" class:multi-action={!!current.secondaryAction}>
			{#if current.secondaryAction}
				<div class="mg2-toast dual-toast" role="status" aria-atomic="true">
					<Icon name="check_circle" size={18} />
					<p>{[current.message, current.detail].filter(Boolean).join(' ')}</p>
					{#if current.action}<Button
							variant="tertiary"
							onclick={() => {
								const action = current.action;
								toast.dismiss();
								action?.run();
							}}>{current.action.label}</Button
						>{/if}
					<Button
						variant="tertiary"
						onclick={() => {
							const action = current.secondaryAction;
							toast.dismiss();
							action?.run();
						}}>{current.secondaryAction.label}</Button
					>
				</div>
			{:else}<Toast
					open
					message={[current.message, current.detail].filter(Boolean).join(' ')}
					tone={current.tone === 'error' ? 'danger' : 'neutral'}
					actionLabel={current.action?.label}
					duration={0}
					onaction={() => current.action?.run()}
					ondismiss={() => {
						if (toast.current?.id === current.id) toast.dismiss();
					}}
				/>{/if}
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
	.toast-host.multi-action {
		max-width: 560px;
		inset-block-end: 28px;
	}
	.dual-toast {
		width: 100%;
		box-shadow: none;
		gap: 5px;
	}
	.dual-toast p {
		margin-inline-end: 5px;
	}
	@media (max-width: 480px) {
		.dual-toast {
			flex-wrap: wrap;
		}
		.dual-toast p {
			flex-basis: 70%;
		}
	}
</style>
