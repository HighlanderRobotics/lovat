<script lang="ts">
	import {
		Badge,
		Button,
		ProgressBar,
	} from '@highlanderrobotics/magnolia-svelte/v2';
	import Icon from '#lib/components/Icon.svelte';

	// Visual fixture only; this component has no assignment, persistence, or mutation hooks.
	const homework = [
		{
			title: 'Scout a practice match',
			kind: 'Match scouting · Due Dec 16',
			state: 'In progress',
			tone: 'accent',
			icon: 'check_box',
			action: 'Resume',
		},
		{
			title: 'Pit scouting checklist',
			kind: 'Pit scouting · Dec 9',
			state: 'Revision needed',
			tone: 'warning',
			icon: 'check_circle',
			action: 'Feedback',
		},
		{
			title: 'Scouting basics',
			kind: 'Orientation · Dec 2',
			state: 'Complete',
			tone: 'success',
			icon: 'check_box',
		},
	] as const;
	const completed = homework.filter((item) => item.state === 'Complete').length;
</script>

<div class="scout-columns">
	<section class="scout-panel">
		<h2><Icon name="check_box" size={18} />My homework</h2>
		<ul class="homework">
			{#each homework as item (item.title)}
				<li>
					<Icon name={item.icon} size={20} />
					<div class="description">
						<strong>{item.title}</strong><span class="scout-meta"
							>{item.kind}</span
						>
					</div>
					<Badge label={item.state} tone={item.tone} quiet />
					{#if 'action' in item}<Button variant="secondary" disabled
							>{item.action}</Button
						>{/if}
				</li>
			{/each}
		</ul>
	</section>
	<aside class="scout-panel">
		<h2><Icon name="check_circle" size={18} />Training progress</h2>
		<p>{completed} of {homework.length} complete</p>
		<ProgressBar
			label="Homework complete"
			tone="accent"
			value={(100 * completed) / homework.length}
		/>
		<dl class="totals">
			<div>
				<dt>Open</dt>
				<dd>1</dd>
			</div>
			<div>
				<dt>Needs revision</dt>
				<dd>1</dd>
			</div>
			<div>
				<dt>Completed</dt>
				<dd>{completed}</dd>
			</div>
		</dl>
	</aside>
</div>

<style>
	.homework {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.homework li {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 64px;
	}
	.homework li + li {
		border-top: 1px solid var(--mg-line-subtle, #414141);
	}
	.description {
		display: grid;
		gap: 3px;
		min-width: 0;
		flex: 1;
	}
	.description strong {
		font-weight: 500;
	}
	p {
		margin: 0 0 6px;
		font-size: 18px;
	}
	.totals {
		display: grid;
		gap: 10px;
		margin: 14px 0 0;
		padding-top: 12px;
		border-top: 1px solid var(--mg-line-subtle, #414141);
	}
	.totals div {
		display: flex;
		justify-content: space-between;
		gap: 10px;
	}
	dt {
		color: var(--mg-fg-secondary, #b7b7b7);
	}
	dd {
		margin: 0;
	}
</style>
