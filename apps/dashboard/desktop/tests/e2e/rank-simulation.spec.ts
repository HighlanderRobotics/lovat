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
		.locator('.alliance.' + opponent + ' .team strong')
		.first()
		.innerText();
	const rp = table.locator('tr[data-team="' + team + '"] td').nth(3);
	const initialRp = Number.parseInt(await rp.innerText());
	const loss = state.endsWith('tie') ? 1 : 3;

	await modeled
		.getByRole('button', { name: new RegExp(outcome + ' wins') })
		.click();
	await expect(
		modeled.getByRole('button', { name: new RegExp(outcome + ' wins') }),
	).toHaveAttribute('aria-pressed', 'true');
	await expect
		.poll(async () => Number.parseInt(await rp.innerText()))
		.toBe(initialRp - loss);
	await expect
		.poll(() => table.locator('tbody').innerText())
		.not.toBe(baseline);
	const second = matches.filter({ hasText: 'Predicted ·' }).first();
	await second.getByRole('button', { name: / tie$/ }).click();
	await outcomes.getByRole('button', { name: 'Changed', exact: true }).click();
	await expect(matches).toHaveCount(2);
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
