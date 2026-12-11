import { expect, test } from '@playwright/test';

test('strategy overview shows the breakdown and saved alliance notes without guessing bonuses', async ({
	page,
}) => {
	await page.goto('/dashboard/strategy');
	await page.getByRole('button', { name: /8033’s next match/ }).click();
	const breakdown = page.getByRole('region', { name: 'Alliance breakdown' });
	await expect(
		breakdown.getByText('Fuel output', { exact: true }),
	).toBeVisible();
	await expect(breakdown.getByText('Scoring rate').first()).toBeVisible();
	const bonuses = page.getByRole('region', { name: 'Qualification bonuses' });
	await expect(bonuses).toContainText(
		'Official bonuses are available after the match.',
	);
	await expect(bonuses.getByText('Earned', { exact: true })).toHaveCount(0);
	await page.getByRole('button', { name: 'View notes', exact: true }).click();
	await page
		.getByRole('textbox', { name: /Partner notes for/ })
		.first()
		.fill('Start near the trench.');
	await page.getByRole('button', { name: 'Overview', exact: true }).click();
	await expect(
		page.getByRole('region', { name: 'Alliance notes summary' }),
	).toContainText('Start near the trench.');
});

test('alliance viewer totals appear after all stations are selected and clear with the lineup', async ({
	page,
}) => {
	test.setTimeout(20_000);
	await page.goto('/dashboard/strategy/alliance');
	const totals = page.getByRole('region', { name: 'Alliance totals' });
	await expect(totals).toContainText('Avg. fuel output');
	await expect(totals.locator('strong')).toHaveText(['—', '—']);
	const dialog = page.getByRole('dialog', { name: 'Select team' });
	for (const [station, team] of [8033, 5940, 1323].entries()) {
		await page
			.getByRole('button', { name: `R${station + 1}: Choose team` })
			.click();
		await dialog.getByRole('searchbox').fill(String(team));
		await dialog
			.locator('.team-option')
			.filter({ hasText: String(team) })
			.first()
			.click();
	}
	await expect(totals.locator('strong')).toHaveText(['244.0', '326.0']);
	const lineup = page.getByRole('heading', { name: 'Lineup', exact: true });
	const firstStation = page.getByRole('button', { name: 'R1: 8033' });
	for (const width of [393, 1440]) {
		await page.setViewportSize({ width, height: 960 });
		await expect
			.poll(async () => {
				const [heading, metrics, team] = await Promise.all(
					[lineup, totals, firstStation].map((element) =>
						element.boundingBox(),
					),
				);
				return !!(
					heading &&
					metrics &&
					team &&
					metrics.x > heading.x + heading.width &&
					metrics.y + metrics.height <= team.y &&
					metrics.x + metrics.width <= width
				);
			})
			.toBe(true);
	}
	await page.getByRole('button', { name: 'R2: 5940' }).click();
	await dialog.getByRole('button', { name: 'Clear station' }).click();
	await expect(totals.locator('strong')).toHaveText(['—', '—']);
	await page.getByRole('button', { name: 'R2: Choose team' }).click();
	await dialog.getByRole('searchbox').fill('10221');
	await dialog
		.locator('.team-option')
		.filter({ hasText: '10221' })
		.first()
		.click();
	await expect(totals.locator('strong')).toHaveText(['282.0', '377.0']);
});
