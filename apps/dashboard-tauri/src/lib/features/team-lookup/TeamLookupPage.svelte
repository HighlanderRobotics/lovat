<script lang="ts">
	import { page } from '$app/state';
	import { untrack, tick } from 'svelte';
	import { Button } from '@highlanderrobotics/magnolia-svelte/v2';
	import type { FeaturePageProps } from '#lib/app/screens.ts';
	import type { RouteName } from '#lib/app/routing/routes.ts';
	import { routePath } from '#lib/app/routing/routes.ts';
	import {
		answerText,
		distribution,
		isAnswered,
		metricStanding,
		robotPhoto,
		scopedReports,
		type Answer,
		type Form,
		type Question,
		type Report,
	} from '#lib/features/team-lookup/model.ts';
	import Segments from '#lib/features/team-lookup/Segments.svelte';

	let { session, route, onaction }: FeaturePageProps = $props();
	const lookup = $derived(session.teamLookup);
	const data = $derived(lookup.data);
	const tabs = ['Metrics', 'Breakdowns', 'Custom forms'];
	const params = $derived(page.url.searchParams);
	const requestedTeam = $derived(Number(params.get('team')));
	const teamNumber = $derived(
		Number.isSafeInteger(requestedTeam) && requestedTeam > 0
			? requestedTeam
			: lookup.team,
	);
	const team = $derived(data.teams.find((team) => team.number === teamNumber));
	const source = $derived(
		data.sources.find(
			(source) => source.id === (params.get('source') ?? lookup.source),
		) ?? data.sources[0],
	);
	const season = $derived(
		data.seasons.find((season) => season.id === source.season),
	);
	const scoped = $derived(scopedReports(data, source));
	const reports = $derived(
		scoped.filter((report) => report.team === teamNumber),
	);
	const photo = $derived(team && robotPhoto(data, team, source));
	let brokenPhoto = $state<string>();
	const metric = $derived(
		route === 'lookup.metric'
			? season?.categories
					.flatMap((category) => category.metrics)
					.find((metric) => metric.id === params.get('item'))
			: undefined,
	);
	const breakdown = $derived(
		route === 'lookup.breakdown'
			? season?.breakdowns.find((item) => item.id === params.get('item'))
			: undefined,
	);
	const form = $derived(
		route === 'lookup.question'
			? season?.forms.find((form) => form.id === params.get('form'))
			: undefined,
	);
	const question = $derived(
		form?.questions.find((question) => question.id === params.get('item')),
	);
	const report = $derived(
		route === 'lookup.report'
			? reports.find((report) => report.id === params.get('item'))
			: undefined,
	);
	const overview = $derived(route === 'lookup.overview');
	const title = $derived(
		overview
			? 'Team Lookup'
			: (metric?.label ??
					breakdown?.label ??
					question?.label ??
					(report ? (report.match ?? 'Scouting report') : 'Details')),
	);
	const scrollKey = $derived(
		overview
			? `overview:${lookup.tab}`
			: `${route}:${teamNumber}:${source.id}:${params.toString()}`,
	);
	$effect(() => {
		const selectedTeam = requestedTeam,
			selectedSource = params.get('source');
		untrack(() => {
			if (Number.isSafeInteger(selectedTeam) && selectedTeam > 0)
				lookup.team = selectedTeam;
			if (
				selectedSource &&
				data.sources.some((option) => option.id === selectedSource)
			)
				lookup.source = selectedSource;
		});
	});
	let body = $state<HTMLElement>();
	let teamField = $state('');
	$effect(() => {
		const value = teamNumber;
		untrack(() => (teamField = String(value)));
	});
	$effect(() => {
		const element = body,
			key = scrollKey;
		if (element)
			untrack(() => {
				const top = lookup.scrolls[key] ?? 0;
				void tick().then(() => {
					if (body === element && scrollKey === key) element.scrollTop = top;
				});
			});
	});
	function setTeam(number: number) {
		if (!Number.isSafeInteger(number) || number < 1) return;
		lookup.team = number;
		if (params.has('team') || params.has('source'))
			onaction({
				type: 'navigation.open',
				route: 'lookup.overview',
				replace: true,
				params: { team: String(number), source: source.id },
			});
	}
	function setSource(id: string) {
		lookup.source = id;
		if (params.has('team') || params.has('source'))
			onaction({
				type: 'navigation.open',
				route: 'lookup.overview',
				replace: true,
				params: { team: String(teamNumber), source: id },
			});
	}
	const format = (value: number | undefined, unit?: string) =>
		value === undefined
			? '—'
			: `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(value)}${unit ? ' ' + unit : ''}`;
	function detailParams(item: string, form?: string) {
		return {
			team: String(teamNumber),
			source: source.id,
			item,
			...(form ? { form } : {}),
		};
	}
	function answers(form: Form, question: Question) {
		return reports.flatMap((report) => {
			const answer = report.forms?.[form.id]?.[question.id];
			return isAnswered(answer) ? [{ report, answer }] : [];
		});
	}
</script>

{#snippet link(
	target: RouteName,
	item: string,
	label: string,
	value: string,
	subtitle?: string,
	formId?: string,
)}
	{@const search = detailParams(item, formId)}
	<a
		class="result"
		href={routePath(target) + '?' + new URLSearchParams(search)}
		onclick={(event) => {
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
				return;
			event.preventDefault();
			onaction({ type: 'navigation.open', route: target, params: search });
		}}
	>
		<span
			><strong>{label}</strong>{#if subtitle}<small>{subtitle}</small
				>{/if}</span
		>
		<span class="detail-value">{value} <span aria-hidden="true">›</span></span>
	</a>
{/snippet}

{#snippet reportLink(report: Report, value: string)}
	{@render link(
		'lookup.report',
		report.id,
		report.match ?? 'Team report',
		value,
		report.scouter,
	)}
{/snippet}

{#snippet original(question: Question, answer: Answer)}
	{#if question.kind === 'photo' && typeof answer === 'string' && /^\/(?!\/)/.test(answer)}
		<img class="answer-photo" src={answer} alt={question.label} />
	{:else}<p class="original-answer">{answerText(question, answer)}</p>{/if}
{/snippet}

<section class="lookup">
	<header>
		<Button
			variant="tertiary"
			aria-label="Back"
			onclick={() => onaction({ type: 'navigation.back' })}>‹</Button
		>
		<h1>{title}</h1>
		<span></span>
	</header>
	{#if overview}
		<div class="controls">
			<form
				onsubmit={(event) => {
					event.preventDefault();
					setTeam(Number(teamField));
				}}
			>
				<label
					>Team number<input
						inputmode="numeric"
						pattern="[0-9]+"
						bind:value={teamField}
					/></label
				>
				<Button type="submit" variant="secondary">Go</Button>
			</form>
			<label
				>Data source<select
					value={source.id}
					onchange={(event) => setSource(event.currentTarget.value)}
					>{#each data.sources as item (item.id)}<option value={item.id}
							>{item.label}</option
						>{/each}</select
				></label
			>
		</div>
		<div class="lookup-tabs" aria-label="Team lookup views">
			{#each tabs as tab}<button
					aria-pressed={lookup.tab === tab}
					onclick={() => (lookup.tab = tab)}>{tab}</button
				>{/each}
		</div>
	{/if}
	<div
		class="lookup-body"
		bind:this={body}
		onscroll={(event) =>
			(lookup.scrolls[scrollKey] = event.currentTarget.scrollTop)}
	>
		{#if overview}
			<div class="team-header">
				{#if photo && brokenPhoto !== photo}<img
						src={photo}
						alt={`Team ${teamNumber} robot`}
						onerror={() => (brokenPhoto = photo)}
					/>{/if}
				<h2>{teamNumber}{team ? ' · ' + team.name : ''}</h2>
				<p>
					{season?.label} · {reports.length} scouting {reports.length === 1
						? 'report'
						: 'reports'}
				</p>
			</div>
			{#if !reports.length}<p>
					No scouting reports for this team in {source.label}.
				</p>
			{:else if lookup.tab === 'Metrics'}
				{#each season?.categories ?? [] as category (category.id)}
					<section>
						<h3>{category.label}</h3>
						{#each category.metrics as item (item.id)}
							{@const standing = metricStanding(item, scoped, teamNumber)}
							{@render link(
								'lookup.metric',
								item.id,
								item.label,
								format(standing.value, item.units),
								standing.rank
									? `Rank ${standing.rank} of ${standing.total}`
									: 'No recorded values',
							)}
						{/each}
					</section>
				{/each}
			{:else if lookup.tab === 'Breakdowns'}
				{#each season?.breakdowns ?? [] as item (item.id)}
					{@const values = reports
						.map((report) => report.breakdowns?.[item.id])
						.filter(isAnswered)}
					<section>
						{@render link(
							'lookup.breakdown',
							item.id,
							item.label,
							'',
							`${values.length} recorded answers`,
						)}
						{#if values.length}<Segments
								segments={distribution(item.options, values)}
							/>{/if}
					</section>
				{:else}<p>No breakdowns configured for this season.</p>{/each}
			{:else}
				{#each season?.forms ?? [] as form (form.id)}
					{@const responses = reports.filter(
						(report) => report.forms?.[form.id] != null,
					)}
					<section>
						<h3>{form.label}</h3>
						<p>
							{responses.length}
							{responses.length === 1 ? 'response' : 'responses'}
						</p>
						{#each form.questions as question (question.id)}
							{@const rows = answers(form, question)}
							<div class="answer-summary">
								{@render link(
									'lookup.question',
									question.id,
									question.label,
									rows.length > 1 ? String(rows.length) : '',
									undefined,
									form.id,
								)}
								{#if !rows.length}<p>No answer</p>
								{:else if responses.length === 1}{@render original(
										question,
										rows[0].answer,
									)}
								{:else if question.options}
									{#each distribution( question.options, rows.map((row) => row.answer) ) as item (item.id)}
										<div class="option">
											<label
												>{item.label}
												<strong>{Math.round(item.percent)}%</strong><progress
													max="100"
													value={item.percent}
												></progress></label
											>
										</div>
									{/each}
								{:else if question.kind === 'rating'}
									{@const ratings = rows.flatMap((row) =>
										typeof row.answer === 'number' ? [row.answer] : [],
									)}
									<p>
										{format(
											ratings.length
												? ratings.reduce((a, b) => a + b, 0) / ratings.length
												: undefined,
										)} average
									</p>
								{:else if question.kind === 'boolean'}
									<p>
										{Math.round(
											(100 * rows.filter((row) => row.answer === true).length) /
												rows.length,
										)}% Yes
									</p>
								{:else if question.kind === 'photo'}<p>
										{rows.length} photo responses
									</p>
								{:else}<p>{rows.length} written answers</p>{/if}
							</div>
						{/each}
					</section>
				{:else}<p>No custom forms configured for this season.</p>{/each}
			{/if}
		{:else}
			<p class="context">Team {teamNumber} · {source.label}</p>
			{#if metric}
				{@const standing = metricStanding(metric, scoped, teamNumber)}
				<section class="summary">
					<strong>{format(standing.value, metric.units)}</strong><span
						>{standing.rank
							? `Rank ${standing.rank} of ${standing.total}`
							: 'Unranked'}</span
					><span>Scope average {format(standing.average, metric.units)}</span>
				</section>
				<section>
					<h3>Match reports</h3>
					{#each reports.filter( (report) => isAnswered(report.metrics?.[metric.id]) ) as entry (entry.id)}
						{@render reportLink(
							entry,
							format(entry.metrics?.[metric.id] ?? undefined, metric.units),
						)}
					{:else}<p>No recorded values.</p>{/each}
				</section>
			{:else if breakdown}
				{@const values = reports
					.map((report) => report.breakdowns?.[breakdown.id])
					.filter(isAnswered)}
				{#if values.length}<section>
						<Segments segments={distribution(breakdown.options, values)} />
					</section>{:else}<p>No recorded values.</p>{/if}
				{#each breakdown.options as option (option.id)}
					{@const matches = reports.filter(
						(report) => report.breakdowns?.[breakdown.id] === option.id,
					)}
					{#if matches.length}<section>
							<h3>{option.label}</h3>
							{#each matches as entry (entry.id)}{@render reportLink(
									entry,
									'',
								)}{/each}
						</section>{/if}
				{/each}
			{:else if form && question}
				<section>
					{#each answers(form, question) as row (row.report.id)}
						<div class="answer">
							{@render reportLink(row.report, '')}{@render original(
								question,
								row.answer,
							)}
						</div>
					{:else}<p>No recorded answers.</p>{/each}
				</section>
			{:else if report}
				<section>
					<h3>{report.match ?? 'Team report'}</h3>
					<p>Scouted by {report.scouter}</p>
				</section>
				{#each season?.categories ?? [] as category (category.id)}
					{@const captured = category.metrics.filter((item) =>
						isAnswered(report.metrics?.[item.id]),
					)}
					{#if captured.length}<section>
							<h3>{category.label}</h3>
							{#each captured as item (item.id)}<p>
									{item.label} · {format(
										report.metrics?.[item.id] ?? undefined,
										item.units,
									)}
								</p>{/each}
						</section>{/if}
				{/each}
				{#each season?.breakdowns ?? [] as item (item.id)}
					{@const value = report.breakdowns?.[item.id]}{#if value}<section>
							<h3>{item.label}</h3>
							<p>
								{item.options.find((option) => option.id === value)?.label ??
									value}
							</p>
						</section>{/if}
				{/each}
				{#each season?.forms ?? [] as item (item.id)}
					{#if report.forms?.[item.id]}<section>
							<h3>{item.label}</h3>
							{#each item.questions as question (question.id)}
								{@const answer =
									report.forms?.[item.id]?.[
										question.id
									]}{#if isAnswered(answer)}<p>{question.label}</p>
									{@render original(question, answer)}{/if}
							{/each}
						</section>{/if}
				{/each}
			{:else}<p>Details are unavailable for this data source.</p>{/if}
		{/if}
	</div>
</section>

<style>
	.lookup {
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
		font-size: 17px;
		text-align: center;
		line-height: 1.3;
		margin: 0;
	}
	h2,
	h3 {
		margin: 0;
		font-size: 17px;
		line-height: 1.4;
	}
	.controls {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px;
		padding: 8px 16px;
	}
	form {
		display: flex;
		align-items: end;
		gap: 4px;
		min-width: 0;
	}
	label {
		display: grid;
		gap: 4px;
		font-size: 13px;
		min-width: 0;
	}
	input,
	select {
		background: #171717;
		color: inherit;
		width: 100%;
		min-width: 0;
		border: 1px solid #666;
		border-radius: 8px;
		height: 44px;
		padding: 0 8px;
		font: inherit;
		font-size: 16px;
	}
	.lookup-tabs {
		display: flex;
		margin: 4px 16px;
		gap: 4px;
		padding: 3px;
		background: #171717;
		border-radius: 10px;
	}
	.lookup-tabs button {
		flex: 1;
		background: transparent;
		color: inherit;
		padding: 8px 3px;
		border-radius: 8px;
		font: inherit;
		cursor: pointer;
	}
	.lookup-tabs button[aria-pressed='true'] {
		background: #3c3c3c;
	}
	.lookup-body {
		overflow: auto;
		flex: 1;
		padding: 14px 16px 26px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.lookup-body section,
	.team-header {
		background: #292929;
		border: 1px solid #424242;
		border-radius: 12px;
		padding: 12px;
		display: grid;
		gap: 7px;
	}
	.team-header img,
	.answer-photo {
		width: 100%;
		max-height: 185px;
		object-fit: cover;
		border-radius: 8px;
	}
	p,
	small {
		color: #b7b7b7;
	}
	.result {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		padding: 9px 0;
		color: inherit;
		text-decoration: none;
		min-height: 44px;
	}
	.result + .result,
	.answer + .answer {
		border-top: 1px solid #424242;
	}
	.result strong,
	.result small {
		display: block;
	}
	.detail-value {
		color: #cbb8ff;
		text-align: right;
		flex: none;
	}
	.summary strong {
		font-size: 25px;
		color: #cbb8ff;
	}
	.answer-summary {
		border-top: 1px solid #424242;
		padding-bottom: 8px;
	}
	.option label {
		display: grid;
		grid-template-columns: 1fr auto;
	}
	progress {
		grid-column: 1/-1;
		width: 100%;
		accent-color: #b59aff;
	}
	.answer {
		padding-bottom: 8px;
	}
</style>
