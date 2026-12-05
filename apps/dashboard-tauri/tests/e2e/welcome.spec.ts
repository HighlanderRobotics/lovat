import { test, expect } from '@playwright/test';
test.skip(
	process.env.LOVAT_CONNECTED_E2E !== '1',
	'Welcome uses the connected build; mock suites enter the Dashboard directly.',
);
test('welcome matches the Figma phone frame without nested page gutters', async ({
	page,
}) => {
	await page.goto('/onboarding');
	await expect(
		page.getByRole('button', { name: 'Sign in', exact: true }),
	).toBeVisible();
	await page.evaluate(() => document.fonts.ready);
	const title = await page
		.getByRole('heading', { name: /Welcome to/ })
		.boundingBox();
	expect(title!.x).toBe(26);
	expect(title!.width).toBe(341);
	expect(title!.y).toBeCloseTo(460, 0);
	const create = await page
		.getByRole('button', { name: 'Create an account', exact: true })
		.boundingBox();
	expect(create!.x).toBe(26);
	expect(create!.width).toBe(341);
	expect(create!.height).toBe(44);
	expect(create!.y).toBeCloseTo(739, 0);
	expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(
		852,
	);
	await page.screenshot({ path: '/tmp/lovat-login-welcome-fixed.png' });
});
test('welcome keeps both actions visible on smaller phones', async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 650 });
	await page.goto('/onboarding');
	await expect(
		page.getByRole('button', { name: 'Sign in', exact: true }),
	).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
		320,
	);
	for (const label of ['Create an account', 'Sign in']) {
		const box = await page
			.getByRole('button', { name: label, exact: true })
			.boundingBox();
		expect(box!.y + box!.height).toBeLessThanOrEqual(650);
	}
});
