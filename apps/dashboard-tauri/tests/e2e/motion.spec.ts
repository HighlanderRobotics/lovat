import { test, expect } from '@playwright/test';
test('native bottom navigation remains mounted while selection moves', async ({
	page,
}) => {
	await page.goto('/dashboard/home');
	const nav = page.getByRole('navigation', { name: 'Dashboard navigation' });
	await nav.evaluate((el) => el.setAttribute('data-persistent-test', 'true'));
	await nav.getByRole('button', { name: 'Forms', exact: true }).click();
	await expect(nav).toHaveAttribute('data-persistent-test', 'true');
	await expect(
		nav.getByRole('button', { name: 'Forms', exact: true }),
	).toHaveAttribute('aria-current', 'page');
	await nav.getByRole('button', { name: 'Home', exact: true }).click();
	await expect(
		nav.getByRole('button', { name: 'Home', exact: true }),
	).toHaveAttribute('aria-current', 'page');
});
test('page swipes reverse with tab direction and leave no animation snapshot', async ({
	page,
}) => {
	await page.goto('/dashboard/home');
	const nav = page.getByRole('navigation', { name: 'Dashboard navigation' });
	await nav.getByRole('button', { name: 'Forms', exact: true }).click();
	await expect(page.locator('.design-frame')).toHaveAttribute(
		'data-navigation-direction',
		'forward',
	);
	await expect(page.locator('.design-motion-host > *')).toHaveCount(0);
	await nav.getByRole('button', { name: 'Home', exact: true }).click();
	await expect(page.locator('.design-frame')).toHaveAttribute(
		'data-navigation-direction',
		'back',
	);
	await expect(page.locator('.design-motion-host > *')).toHaveCount(0);
});
test('form and question tab focus follows the current native section', async ({
	page,
}) => {
	await page.goto('/dashboard/forms/questions');
	await page.getByRole('button', { name: 'Responses', exact: true }).click();
	await expect(
		page.locator('[data-motion-group="tabs"][data-motion-active="Responses"]'),
	).toBeVisible();
	await page.getByRole('button', { name: 'Questions', exact: true }).click();
	await page
		.getByRole('button', { name: 'Add new question', exact: true })
		.click();
	await expect(
		page.getByRole('tablist', { name: 'Question editor' }),
	).toHaveAttribute('data-motion-active', 'Type');
	await page.getByRole('tab', { name: 'Options', exact: true }).click();
	await expect(
		page.getByRole('tablist', { name: 'Question editor' }),
	).toHaveAttribute('data-motion-active', 'Options');
});
test('Settings rises from Home and dismisses downward on Back', async ({
	page,
}) => {
	await page.goto('/dashboard/home');
	const frame = page.locator('.design-frame');
	await page.getByRole('button', { name: 'Settings', exact: true }).click();
	await expect(frame).toHaveAttribute('data-navigation-axis', 'y');
	await expect(frame).toHaveAttribute('data-navigation-direction', 'forward');
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(page).toHaveURL(/dashboard\/home$/);
	await expect(frame).toHaveAttribute('data-navigation-axis', 'y');
	await expect(frame).toHaveAttribute('data-navigation-direction', 'back');
});
test('reduced motion preserves selected controls and disables dialog animation', async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/dashboard/forms');
	await expect(
		page.getByRole('button', { name: 'Forms', exact: true }),
	).toHaveAttribute('aria-current', 'page');
	await page.goto('/dashboard/api-keys');
	await page
		.getByRole('button', { name: 'Create a new key', exact: true })
		.click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveCSS('animation-name', 'none');
});
