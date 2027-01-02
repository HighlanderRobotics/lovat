import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

async function expectGlyphs(page: Page) {
	const failures = await page.evaluate(async () => {
		const icons = [
			...document.querySelectorAll<HTMLElement>('[data-app-glyph]'),
		];
		const failures = new Set<string>();
		const masks = new Map<string, string>();
		for (const icon of icons) {
			const { width, height } = icon.getBoundingClientRect();
			if (!width || !height) continue;
			const name = icon.dataset.appGlyph!;
			if (icon.querySelector('[data-missing-glyph]'))
				failures.add(name + ': unknown glyph');
			const child = icon.firstElementChild;
			if (!child) {
				failures.add(name + ': no artwork');
				continue;
			}
			if (Math.abs(width - height) > 1) failures.add(name + ': distorted');
			if (child instanceof SVGSVGElement) {
				const box = child.getBBox();
				if (
					!box.width ||
					!box.height ||
					box.x < -1 ||
					box.y < -1 ||
					box.x + box.width > 25 ||
					box.y + box.height > 25
				)
					failures.add(name + ': clipped or empty SVG');
			} else {
				const mask = getComputedStyle(child).maskImage;
				const url = mask.match(/^url\("(.*)"\)$/)?.[1];
				if (!url) failures.add(name + ': no mask artwork');
				else masks.set(name, url);
			}
		}
		await Promise.all(
			[...masks].map(async ([name, url]) => {
				try {
					const response = await fetch(url);
					if (!response.ok || !(await response.text()).includes('<svg'))
						failures.add(name + ': invalid asset');
				} catch {
					failures.add(name + ': unavailable asset');
				}
			}),
		);
		return [...failures];
	});
	expect(failures).toEqual([]);
}

test('desktop workspace glyphs are visible and use valid artwork', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists/view?list=dcmp-first&workspace=1');
	const workspace = page.getByRole('region', {
		name: 'Desktop picklist workspace',
	});
	await expect(workspace).toBeVisible();
	await workspace.locator('tr[data-team="8033"] .team').click();
	await expect(
		workspace.getByRole('complementary', { name: 'Selected team details' }),
	).toBeVisible();
	await expectGlyphs(page);
	await workspace.getByRole('button', { name: 'Pin 8033' }).click();
	await expectGlyphs(page);
	await workspace
		.getByRole('button', { name: 'Add column', exact: true })
		.click();
	await expect(page.getByRole('menu', { name: 'Add column' })).toBeVisible();
	await expectGlyphs(page);
});

test('desktop strategy, forms, scouting and settings do not expose missing glyphs', async ({
	page,
}) => {
	for (const route of [
		'home',
		'strategy',
		'strategy/rank-sim',
		'forms',
		'scouting',
		'settings',
		'api-keys',
		'rankings',
		'team-lookup',
	]) {
		await page.goto('/dashboard/' + route);
		await expect(page.locator('.design-frame > .design-page')).toBeVisible();
		await expectGlyphs(page);
	}
});
