import { test, expect } from '@playwright/test';
import manifest from '../../src/lib/design/manifest.json' with { type: 'json' };
test('all Figma reference states render with local images and no browser errors', async ({
	page,
}) => {
	test.setTimeout(180000);
	const errors: string[] = [];
	const external: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('request', (request) => {
		if (
			/^https?:/.test(request.url()) &&
			!request.url().startsWith('http://127.0.0.1:1430/')
		)
			external.push(request.url());
	});
	for (const frame of manifest) {
		await page.goto(`/design/${frame.id.replace(':', '-')}?reference=1`);
		await expect(
			page.locator('.design-frame [data-figma-node]').first(),
			frame.id,
		).toBeVisible();
		await page.evaluate(async () => {
			await document.fonts.ready;
			await Promise.all([...document.images].map((image) => image.decode()));
		});
		expect(
			await page
				.locator('.design-frame img')
				.evaluateAll((images) =>
					images
						.filter((image) => !(image as HTMLImageElement).naturalWidth)
						.map((image) => image.getAttribute('src')),
				),
			frame.id,
		).toEqual([]);
	}
	expect(errors).toEqual([]);
	expect(external).toEqual([]);
});
test('native dashboard fits phone widths and keeps its navigation below content', async ({
	page,
}) => {
	for (const width of [320, 393, 430]) {
		await page.setViewportSize({ width, height: 852 });
		for (const route of [
			'forms',
			'scouting',
			'picklists',
			'strategy',
			'settings',
		]) {
			await page.goto('/dashboard/' + route);
			const nav = page.getByRole('navigation', {
				name: 'Dashboard navigation',
			});
			await expect(nav).toBeVisible();
			const box = await nav.boundingBox();
			expect(box!.x).toBeGreaterThanOrEqual(0);
			expect(box!.y + box!.height).toBeLessThanOrEqual(853);
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth),
			).toBeLessThanOrEqual(width);
		}
	}
});
test('native dialogs keep focus inside and return to their trigger', async ({
	page,
}) => {
	await page.goto('/dashboard/api-keys');
	const trigger = page.getByRole('button', {
		name: 'Create a new key',
		exact: true,
	});
	await trigger.click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toBeVisible();
	await dialog
		.getByRole('textbox', { name: 'Name', exact: true })
		.fill('Draft key');
	for (let i = 0; i < 8; i++) await page.keyboard.press('Tab');
	expect(
		await dialog.evaluate((el) => el.contains(document.activeElement)),
	).toBe(true);
	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
	await expect(trigger).toBeFocused();
});
test('form footer stays in the viewport while the long definition scrolls', async ({
	page,
}) => {
	await page.goto('/dashboard/forms/create');
	await expect(
		page.getByRole('button', { name: 'Create form', exact: true }),
	).toBeVisible();
	for (const height of [852, 650]) {
		await page.setViewportSize({ width: 393, height });
		const button = page.getByRole('button', {
			name: 'Create form',
			exact: true,
		});
		await expect
			.poll(async () => {
				const box = await button.boundingBox();
				return box!.y + box!.height;
			})
			.toBeLessThanOrEqual(height);
		await page
			.locator('.workspace-body')
			.evaluate((el) => (el.scrollTop = el.scrollHeight));
		await expect(button).toBeVisible();
	}
});
