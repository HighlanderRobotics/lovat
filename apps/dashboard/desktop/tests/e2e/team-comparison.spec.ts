import { expect, test } from '@playwright/test';

test('desktop team comparison sorts and filters the roster, shows actual sample counts and plots selected teams', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/dashboard/strategy');
	await page
		.getByRole('complementary', { name: 'Dashboard sidebar' })
		.getByRole('button', { name: 'Team comparison', exact: true })
		.click();
	await expect(page).toHaveURL(/strategy\/comparison/);
	await expect(
		page.getByRole('heading', { name: 'Team comparison', exact: true }),
	).toBeVisible();
	const table = page.getByRole('table', { name: 'Team metric comparison' });
	const own = table.locator('tr[data-team="8033"]');
	await expect(own).toBeVisible();
	await expect(
		own.getByRole('button', { name: 'Compare team 8033' }),
	).toHaveAttribute('aria-pressed', 'true');
	await expect
		.poll(() => own.locator('td').nth(4).innerText())
		.toMatch(/\d+\.\d+\s+\d+\/\d+/);
	await page.getByRole('checkbox', { name: 'Pin compared teams' }).uncheck();
	await table
		.getByRole('button', { name: 'Avg alliance score', exact: true })
		.click();
	await expect(
		table.getByRole('columnheader', { name: /Avg alliance score/ }),
	).toHaveAttribute('aria-sort', 'descending');
	await page.getByRole('searchbox', { name: 'Filter teams' }).fill('5940');
	await expect(table.locator('tbody tr')).toHaveCount(1);
	await table.getByRole('button', { name: 'Compare team 5940' }).click();
	await expect(
		page.getByRole('heading', { name: 'Compare teams (2/5)' }),
	).toBeVisible();
	await expect(
		page.getByRole('heading', { name: 'Qualification trends' }),
	).toBeVisible();
	await expect(
		page.getByRole('heading', { name: 'Metric scatter' }),
	).toBeVisible();
	await page.getByRole('button', { name: 'Clear selection' }).click();
	await expect(
		page.getByRole('heading', { name: 'Compare teams (0/5)' }),
	).toBeVisible();
	await expect(
		page.getByText(
			'Select up to five teams with completed qualification scores.',
		),
	).toBeVisible();
});
