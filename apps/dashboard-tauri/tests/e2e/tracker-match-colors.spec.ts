import { expect, test } from '@playwright/test';

test('final match uses distinct flat alliance colors without hiding scores or RPs', async ({
	page,
}) => {
	await page.goto('/dashboard/matches/post/blue?match=2026casnf_qm15');
	const red = page.getByRole('group', { name: 'Red final score' });
	const blue = page.getByRole('group', { name: 'Blue final score' });
	await expect(red).toBeVisible();
	await expect(blue).toBeVisible();
	await expect(red).not.toHaveCSS(
		'background-color',
		await blue.evaluate((el) => getComputedStyle(el).backgroundColor),
	);
	await expect(red).toHaveCSS('background-image', 'none');
	await expect(blue).toHaveCSS('background-image', 'none');
	await expect(
		page.getByRole('group', { name: 'Red bonus ranking points' }),
	).toBeVisible();
	await expect(
		page.getByRole('group', { name: 'Blue bonus ranking points' }),
	).toBeVisible();
	const tab = page.getByRole('tab', { name: 'Red', exact: true });
	await tab.click();
	await expect(tab).toHaveAttribute('aria-selected', 'true');
	await expect(tab).toHaveCSS(
		'background-color',
		await red.evaluate((el) => getComputedStyle(el).backgroundColor),
	);
});
