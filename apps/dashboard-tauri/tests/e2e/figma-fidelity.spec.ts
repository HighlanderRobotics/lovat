import { test, expect } from '@playwright/test';

// Measurements come from the Figma frames, in CSS pixels at their native 393px width.
test('onboarding uses the Figma name illustration and data introduction', async ({
	page,
}) => {
	await page.goto('/onboarding?step=username');
	await expect(
		page.getByRole('heading', { name: 'Add your name' }),
	).toBeVisible();
	await page.evaluate(() => document.fonts.ready);
	const art = page.locator('.name-art img');
	await expect(art).toHaveAttribute('src', '/design-assets/7a1ef.svg');
	expect(
		await art.evaluate((image: HTMLImageElement) => image.naturalWidth),
	).toBeGreaterThan(0);
	const field = await page
		.getByRole('textbox', { name: 'Username' })
		.boundingBox();
	expect(field!.x).toBe(26);
	expect(field!.width).toBe(341);
	expect(field!.height).toBe(44);
	await page.screenshot({ path: '/tmp/lovat-figma-username.png' });

	await page.goto('/onboarding?step=teamDataSettings');
	const heading = page.getByRole('heading', { name: 'Customize your data' });
	await expect(heading).toBeVisible();
	const title = await heading.boundingBox();
	expect(title!.x).toBe(26);
	expect(title!.y).toBe(26);
	const button = page.getByRole('button', { name: 'Got it', exact: true });
	const box = await button.boundingBox();
	expect(box).toMatchObject({ x: 26, y: 782, width: 341, height: 44 });
	await expect(page.locator('.card-option')).toHaveCount(0);
	await page.screenshot({ path: '/tmp/lovat-figma-data-introduction.png' });
	await button.click();
	await expect(page).toHaveURL(/dashboard\/home/);
});

test('form creation matches Figma field, card and footer dimensions', async ({
	page,
}) => {
	await page.goto('/dashboard/forms/create');
	await page.evaluate(() => document.fonts.ready);
	const name = await page
		.getByRole('textbox', { name: 'Name', exact: true })
		.boundingBox();
	expect(name).toMatchObject({ x: 26, y: 111, width: 341, height: 44 });
	const choices = page.locator('.choice');
	const first = await choices.first().boundingBox();
	expect(first).toMatchObject({ x: 26, y: 201, width: 341, height: 73 });
	const last = await choices.last().boundingBox();
	expect(last!.height).toBe(91);
	const footer = await page
		.getByRole('button', { name: 'Create form', exact: true })
		.boundingBox();
	expect(footer).toMatchObject({ x: 26, y: 782, width: 341, height: 44 });
	await page.screenshot({ path: '/tmp/lovat-figma-create-form.png' });
});

test('main libraries and strategy use Figma typography and spacing', async ({
	page,
}) => {
	for (const screen of ['forms', 'picklists']) {
		await page.goto('/dashboard/' + screen);
		const input = page.getByRole('searchbox');
		await expect(input).toBeVisible();
		const search = await page.locator('.mg2-search').boundingBox();
		expect(search).toMatchObject({ x: 16, y: 92, width: 358, height: 44 });
		const row = await page.locator('.list-row').first().boundingBox();
		expect(row).toMatchObject({ x: 4, y: 148, width: 382, height: 56 });
		await page.screenshot({ path: `/tmp/lovat-figma-${screen}.png` });
	}
	await page.goto('/dashboard/strategy');
	const cards = page.locator('.strategy-menu .card');
	await expect(cards).toHaveCount(6);
	expect(await cards.first().boundingBox()).toMatchObject({
		x: 26,
		y: 136,
		width: 341,
		height: 65,
	});
	expect(await cards.last().boundingBox()).toMatchObject({
		x: 26,
		y: 549,
		width: 341,
		height: 65,
	});
	await page.screenshot({ path: '/tmp/lovat-figma-strategy.png' });
});
