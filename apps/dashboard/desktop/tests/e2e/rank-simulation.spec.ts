import { expect, test } from '@playwright/test';

test('RankSim edits several matches and immediately updates the right-hand rankings', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/dashboard/strategy');
	await page
		.getByRole('complementary', { name: 'Dashboard sidebar' })
		.getByRole('button', { name: 'RankSim', exact: true })
		.click();
	await expect(page).toHaveURL(/strategy\/rank-sim/);
	await expect(
		page.getByRole('heading', { name: 'RankSim', exact: true }),
	).toBeVisible();
	const outcomes = page.getByRole('region', { name: 'Match outcomes' });
	const rankings = page.getByRole('region', { name: 'Simulated rankings' });
	await expect(outcomes).toBeVisible();
	await expect(rankings).toBeVisible();
	const [left, right] = await Promise.all([
		outcomes.boundingBox(),
		rankings.boundingBox(),
	]);
	expect(right!.x).toBeGreaterThanOrEqual(left!.x + left!.width);
	expect(right!.width / (left!.width + right!.width)).toBeGreaterThan(0.25);
	expect(right!.width / (left!.width + right!.width)).toBeLessThan(0.34);
	const table = rankings.getByRole('table', {
		name: 'Projected qualification rankings',
	});
	await expect(table.locator('tbody tr').first()).toBeVisible();
	const baseline = await table.locator('tbody').innerText();
	const matches = outcomes.locator('.match-row');
	await expect(matches.first()).toBeVisible();
	// All mock matches are backed by the explicit sample adapter. Choose a
	// different outcome from the baseline for a visible, modeled match.
	const first = matches.filter({ hasText: 'Predicted ·' }).first();
	await expect(first).toBeVisible();
	const matchLabel = await first.getAttribute('aria-label');
	const modeled = outcomes.getByRole('region', {
		name: matchLabel!,
		exact: true,
	});
	const state = await modeled.locator('.state').innerText();
	const outcome = state.endsWith('red') ? 'blue' : 'red';
	const opponent = outcome === 'blue' ? 'red' : 'blue';
	const team = await modeled
		.locator('.alliance.' + opponent + ' .sim-team strong')
		.first()
		.innerText();
	const rp = table.locator('tr[data-team="' + team + '"] td').nth(3);
	const initialRp = Number.parseInt(await rp.innerText());
	await expect(modeled.locator('[data-desktop-match-row]')).toBeVisible();
	const loss = state.endsWith('tie') ? 1 : 3;

	await modeled
		.getByRole('button', { name: new RegExp(outcome + ' wins') })
		.click();
	await expect(
		modeled.getByRole('button', { name: new RegExp(outcome + ' wins') }),
	).toHaveAttribute('aria-pressed', 'true');
	await expect(modeled.locator('.alliance.' + outcome)).toHaveClass(/winning/);
	await expect(modeled.locator('.alliance.' + opponent)).toHaveClass(/losing/);
	// The selected side uses the unchanged desktop alliance palette.
	await expect(modeled.locator('.alliance.' + outcome)).toHaveCSS(
		'background-color',
		outcome === 'blue' ? 'rgb(54, 64, 119)' : 'rgb(121, 63, 62)',
	);
	await expect
		.poll(async () => Number.parseInt(await rp.innerText()))
		.toBe(initialRp - loss);
	await expect
		.poll(() => table.locator('tbody').innerText())
		.not.toBe(baseline);
	const second = matches.filter({ hasText: 'Predicted ·' }).first();
	await second.getByRole('button', { name: / tie$/ }).click();
	const matchFilter = outcomes.getByRole('group', { name: 'Match filter' });
	await expect(matchFilter).toHaveClass(/mg-tab-list/);
	await matchFilter
		.getByRole('button', { name: 'Changed', exact: true })
		.click();
	await expect(
		matchFilter.getByRole('button', { name: 'Changed', exact: true }),
	).toHaveAttribute('aria-pressed', 'true');
	await expect(matches).toHaveCount(2);
	const reset = modeled.getByRole('button', { name: /reset to prediction$/ });
	await expect(reset).toBeEnabled();
	await reset.click();
	await expect(matches).toHaveCount(1);
	await page
		.getByRole('button', { name: 'Reset scenario', exact: true })
		.click();
	await expect(matches).toHaveCount(0);
	await expect.poll(() => table.locator('tbody').innerText()).toBe(baseline);
	await outcomes.getByRole('button', { name: 'Played', exact: true }).click();
	await expect(matches.first()).toBeVisible();
	await expect(
		matches.first().getByRole('button', { name: / wins$/ }),
	).toHaveCount(0);
});

test('RankSim surfaces the most consequential upcoming matches for any focused team', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/dashboard/strategy/rank-sim');
	const outcomes = page.getByRole('region', { name: 'Match outcomes' });
	const rankings = page.getByRole('region', { name: 'Simulated rankings' });
	const ranks = rankings.locator('tbody tr');
	await expect(ranks.first()).toBeVisible();
	await outcomes
		.getByRole('button', { name: 'Rank impact', exact: true })
		.click();
	await expect(
		outcomes.getByText('Sorted by rank swing for #8033'),
	).toBeVisible();
	const focus = rankings
		.getByRole('button', { name: /Focus team / })
		.filter({ hasNotText: '✓' })
		.first();
	const label = (await focus.getAttribute('aria-label'))!;
	const team = label.split(' ').at(-1)!;
	await focus.click();
	await expect(
		outcomes.getByText('Sorted by rank swing for #' + team),
	).toBeVisible();
	await expect(
		rankings.getByRole('button', { name: label, exact: true }),
	).toHaveAttribute('aria-pressed', 'true');
	const rows = outcomes.locator('.rank-impact');
	await expect(rows.first()).toBeVisible();
	const spreads = await rows.locator('strong').allTextContents();
	const widths = spreads.map((range) => {
		const values = range.replace('#', '').split('–').map(Number);
		return (values[1] ?? values[0]) - values[0];
	});
	expect(widths).toEqual([...widths].sort((a, b) => b - a));
	await outcomes.getByRole('button', { name: 'Played', exact: true }).click();
	await expect(rows).toHaveCount(0);
	await outcomes.getByRole('button', { name: 'Upcoming', exact: true }).click();
	await outcomes
		.getByRole('button', { name: 'Schedule order', exact: true })
		.click();
	await expect(rows).toHaveCount(0);
});
