<script lang="ts">
	import {
		Button,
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
		<Button
			variant="tertiary"
			aria-label="Back"
			onclick={() => onaction({ type: 'navigation.back' })}>‹</Button
		>
		<h1>Form settings</h1>
		<Button
			variant="tertiary"
			aria-label="Copy form"
			onclick={() => onaction({ type: 'forms.copy' })}>▢</Button
		>
	</header>
	<div class="settings-fields" data-layout-role="body">
		<TextField label="Name" bind:value={form.name} required />
		<TextArea
			label="Description"
			bind:value={form.description}
			maxlength={280}
		/>
		<fieldset disabled>
			<legend>Target</legend>
			{#each ['team', 'match', 'alliance'] as kind}
				<Button
					variant={session.forms.formKind === kind ? 'primary' : 'secondary'}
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
				>Publish form as a template</Button
			>
			<Button
				variant="danger"
				onclick={() =>
					onaction({ type: 'navigation.open', route: 'forms.delete-confirm' })}
				>Delete form</Button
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
		padding: 4px;
	}
	h1 {
		margin: 0;
		text-align: center;
		font-size: 17px;
	}
	.settings-fields {
		flex: 1;
		overflow: auto;
		display: flex;
		flex-direction: column;
		gap: 18px;
		padding: 16px 26px 26px;
	}
	fieldset {
		display: flex;
		gap: 6px;
		padding: 6px 0 0;
		margin: 0;
		min-width: 0;
	}
	legend {
		font-size: 13px;
		font-weight: 500;
	}
	.actions {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
</style>
