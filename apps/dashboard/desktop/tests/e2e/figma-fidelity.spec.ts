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
		let controlHeight = 0;
		if (screen === 'forms') {
			const postMatch = page.getByRole('button', {
				name: 'Post-match questions',
			});
			await expect(postMatch).toBeVisible();
			const control = await postMatch.boundingBox();
			expect(control).toMatchObject({ y: 92, height: 44 });
			controlHeight = 44;
		}
		const search = await page.locator('.mg2-search').boundingBox();
		expect(search).toMatchObject({
			x: 16,
			y: 92 + controlHeight,
			width: 358,
			height: 44,
		});
		const row = await page.locator('.list-row').first().boundingBox();
		expect(row).toMatchObject({
			x: 4,
			y: 148 + controlHeight,
			width: 382,
			height: 56,
		});
		await page.screenshot({ path: `/tmp/lovat-figma-${screen}.png` });
	}
	await page.goto('/dashboard/strategy');
	const cards = page.locator('.strategy-menu .card');
	await expect(cards.locator('strong')).toHaveText([
		'8033’s next match',
		'Match Plans',
		'Predicted Qual Rankings',
		'Match Predictor',
		'Alliance Viewer',
		'Export Data',
		'Quick Whiteboard',
	]);
	expect(await cards.first().boundingBox()).toMatchObject({
		x: 26,
		y: 136,
		width: 341,
		height: 65,
	});
	expect(
		await cards.filter({ hasText: 'Export Data' }).boundingBox(),
	).toMatchObject({
		x: 26,
		y: 549,
		width: 341,
		height: 65,
	});
	await page.screenshot({ path: '/tmp/lovat-figma-strategy.png' });
});

test('key dialog uses the Figma modal width, placement and body type', async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/dashboard/api-keys');
	await page
		.getByRole('button', { name: 'Create a new key', exact: true })
		.click();
	const dialog = page.getByRole('dialog', {
		name: 'Create an API key',
		exact: true,
	});
	await expect(dialog).toBeVisible();
	await page.evaluate(() => document.fonts.ready);
	const box = await dialog.boundingBox();
	expect(box!.x).toBe(16);
	expect(box!.width).toBe(358);
	expect(box!.y).toBeCloseTo(241, 0);
	expect(
		await dialog
			.locator('.key-description')
			.evaluate((el) => getComputedStyle(el).fontSize),
	).toBe('15px');
	await page.screenshot({ path: '/tmp/lovat-figma-modal-final.png' });
});

test('empty states render the supplied Figma artwork at its native proportions', async ({
	page,
}) => {
	await page.goto('/dashboard/forms');
	await page
		.getByRole('searchbox', { name: 'Search forms' })
		.fill('No such form 49254');
	const art = page.locator('.illustrated-empty-state img');
	await expect(art).toHaveAttribute('src', '/design-assets/7c677.png');
	expect(
		await art.evaluate((img: HTMLImageElement) => img.naturalWidth),
	).toBeGreaterThan(0);
	const box = await art.boundingBox();
	expect(box!.width).toBe(341);
	expect(box!.height).toBe(125);
	await page.screenshot({ path: '/tmp/lovat-empty-state-artwork.png' });
});

test('navigation reserves the iPhone bottom safe area once', async ({
	page,
}) => {
	await page.goto('/dashboard/home');
	await page.addStyleTag({
		content:
			'.design-viewport { padding-top:47px !important; padding-bottom:34px !important; }',
	});
	await page.evaluate(() => window.dispatchEvent(new Event('resize')));
	const nav = page.getByRole('navigation', { name: 'Dashboard navigation' });
	await expect(nav).toBeVisible();
	const box = await nav.boundingBox();
	expect(box!.height).toBe(61);
	expect(box!.y + box!.height).toBe(818);
	await page.screenshot({ path: '/tmp/lovat-navbar-safe-area.png' });
});
