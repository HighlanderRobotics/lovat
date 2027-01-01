import { expect, test } from '@playwright/test';
test('desktop scouting validation lists completed coverage and opens original report', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/dashboard/scouting');
	const rail = page.getByRole('navigation', {
		name: 'Desktop Dashboard navigation',
	});
	await rail.getByRole('button', { name: 'Validation', exact: true }).click();
	await expect(
		page.getByRole('heading', { name: 'Validation', exact: true }),
	).toBeVisible();
	await expect(page.getByLabel('Report quality summary')).toContainText(
		'Missing own reports',
	);
	await expect(
		page.getByRole('region', { name: 'Review queue results' }),
	).toBeVisible();
	const details = page.getByRole('region', { name: 'Selected match evidence' });
	await expect(
		details.getByRole('heading', { name: 'Scouted vs official points' }),
	).toBeVisible();
	await expect(details).toContainText(
		'Demo reports have no captured scoring measurements',
	);
	await expect(details).toContainText('Missing own');
	const first = details.getByRole('button', { name: /Open report / }).first();
	await expect(first).toBeVisible();
	await first.click();
	await expect(page).toHaveURL(/\/dashboard\/reports\/|report=/);
	await expect(
		page.getByRole('heading', { name: /Scout report/i }),
	).toBeVisible();
	await expect(
		page.getByText(/demo report confirms a submission/),
	).toBeVisible();
});
