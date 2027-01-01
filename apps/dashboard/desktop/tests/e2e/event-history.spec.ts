import { expect, test } from '@playwright/test';
test.use({ viewport: { width: 1440, height: 900 } });
test('historical explorer uses catalog, handles missing official snapshots, and preserves active event', async ({
	page,
}) => {
	await page.goto('/dashboard/strategy');
	await page
		.getByRole('complementary', { name: 'Dashboard sidebar' })
		.getByRole('button', { name: 'Event history', exact: true })
		.click();
	await expect(page).toHaveURL('/dashboard/strategy/history');
	await expect(
		page.getByRole('region', { name: 'Historical events' }),
	).toBeVisible();
	const details = page.getByRole('region', {
		name: 'Historical event details',
	});
	await expect(details).toBeVisible();
	await expect(
		details.getByRole('region', { name: 'Awards', exact: true }),
	).toContainText('not been imported or is unavailable');
	await expect(
		details.getByRole('region', { name: 'District points and qualification' }),
	).toContainText('not official district point totals');
	await page
		.getByRole('searchbox', { name: 'Search history' })
		.fill('not-a-tournament');
	await expect(
		page.getByText('No events match this season and filter.'),
	).toBeVisible();
	await page.getByRole('searchbox', { name: 'Search history' }).clear();
	await expect(details).toBeVisible();
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(page).toHaveURL('/dashboard/strategy');
	await expect(
		page.getByRole('region', { name: 'Alliance partner readiness' }),
	).toBeVisible();
});
