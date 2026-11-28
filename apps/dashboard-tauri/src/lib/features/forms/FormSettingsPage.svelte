<script lang="ts">
	import {
		Button,
		IconButton,
		Switch,
		TextArea,
		TextField,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	let { session, onaction }: FeaturePageProps = $props();
	const form = $derived(session.forms.settings);
</script>

<section class="form-settings">
	<header>
		<IconButton
			variant="tertiary"
			label="Back"
			onclick={() => onaction({ type: 'navigation.back' })}
		>
			{#snippet icon()}<img src="/design-assets/0ccbb.svg" alt="" />{/snippet}
		</IconButton>
		<h1>{form.name || 'Form settings'}</h1>
		<IconButton
			variant="tertiary"
			label="Copy form"
			onclick={() => onaction({ type: 'forms.copy' })}
		>
			{#snippet icon()}<img src="/design-assets/27a90.svg" alt="" />{/snippet}
		</IconButton>
	</header>
	<div class="settings-fields" data-layout-role="body">
		<TextField label="Name" bind:value={form.name} required />
		<TextArea
			label="Description"
			bind:value={form.description}
			maxlength={280}
			characterLimit={280}
			rows={7}
		/>
		<fieldset disabled>
			<legend>Target</legend>
			{#each ['team', 'match', 'alliance'] as kind}
				<Button
					variant="tertiary"
					class={(session.forms.formId === 'DCMP Break Scouting'
						? 'alliance'
						: session.forms.formKind) === kind
						? 'selected-target'
						: ''}
					disabled>{kind[0].toUpperCase() + kind.slice(1)}</Button
				>
			{/each}
		</fieldset>
		<Switch label="Accept responses" bind:checked={form.acceptResponses} />
		<div class="actions">
			<Button
				variant="secondary"
				onclick={() => onaction({ type: 'forms.export' })}
				>Export form data</Button
			>
			<Button
				variant="secondary"
				onclick={() => onaction({ type: 'forms.publish' })}
				><img src="/design-assets/6fef1.svg" alt="" />Publish form as a template</Button
			>
			<Button
				variant="danger"
				onclick={() =>
					onaction({ type: 'navigation.open', route: 'forms.delete-confirm' })}
				><img src="/design-assets/534ef.svg" alt="" />Delete form</Button
			>
		</div>
	</div>
</section>

<style>
	.form-settings {
		position: absolute;
		inset: 0 0 var(--keyboard-inset, 0px);
		display: flex;
		flex-direction: column;
		background: #1f1f1f;
	}
	header {
		display: grid;
		grid-template-columns: 44px 1fr 44px;
		align-items: center;
		padding: 12px 4px 4px;
	}
	h1 {
		margin: 0;
		text-align: center;
		font-size: 17px;
		font-weight: 500;
	}
	.settings-fields {
		flex: 1;
		overflow: auto;
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 5px 26px 26px;
	}
	fieldset {
		display: flex;
		gap: 6px;
		padding: 10px 0 0;
		margin: 0;
		min-width: 0;
	}
	legend {
		font-size: 13px;
		font-weight: 500;
	}
	fieldset :global(button:disabled) {
		flex: 1;
		min-height: 36px;
		height: 36px;
		color: #b7b7b7;
		opacity: 1;
	}
	fieldset :global(button.selected-target:disabled) {
		background: #292929;
		color: #848484;
	}
	.settings-fields :global(.mg2-textarea textarea) {
		max-height: 174px;
		resize: none;
	}
	.settings-fields :global(.mg2-switch) {
		background: transparent;
		padding-inline: 10px;
	}
	.actions {
		margin-top: auto;
		padding-top: 18px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
</style>
