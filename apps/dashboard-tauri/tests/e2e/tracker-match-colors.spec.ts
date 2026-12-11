import { expect, test } from '@playwright/test';

test('match gradient covers the viewport without tinting score or tab surfaces', async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/dashboard/matches/post/blue?match=2026casnf_qm15');
	const root = page.locator('html');
	const score = page.locator('.official-score');
	const blue = page.getByRole('tab', { name: 'Blue', exact: true });
	const red = page.getByRole('tab', { name: 'Red', exact: true });

	await expect(score).toBeVisible();
	await expect(score).toHaveCSS('background-color', 'rgb(41, 41, 41)');
	await expect(score).toHaveCSS('background-image', 'none');
	await expect(
		score.getByRole('img', { name: 'Supercharged: earned' }),
	).toBeVisible();
	await expect(
		score.getByRole('img', { name: 'Supercharged: not earned' }),
	).toBeVisible();
	const selectedColor = await blue.evaluate(
		(tab) => getComputedStyle(tab).backgroundColor,
	);
	await expect(root).toHaveAttribute('data-alliance', 'blue');
	await expect(root).toHaveCSS(
		'background-image',
		/linear-gradient.*rgb\(44, 61, 161\)/,
	);
	await expect(root).toHaveCSS('animation-name', 'none');
	await expect(
		page.locator('.mg-v2').filter({ has: page.locator('.design-viewport') }),
	).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');

	await red.click();
	await expect(root).toHaveAttribute('data-alliance', 'red');
	await expect(root).toHaveCSS(
		'background-image',
		/linear-gradient.*rgb\(161, 44, 54\)/,
	);
	await expect(red).toHaveCSS('background-color', selectedColor);
	await expect(page.locator('.workspace-page')).toHaveCSS(
		'background-color',
		'rgba(0, 0, 0, 0)',
	);

	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(root).not.toHaveAttribute('data-alliance');
	await expect(root).toHaveCSS('background-image', 'none');
});
