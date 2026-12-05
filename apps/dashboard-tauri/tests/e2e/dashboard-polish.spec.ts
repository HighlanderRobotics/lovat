import { test, expect } from '@playwright/test';

test('empty illustration has space below search and team cards use the legacy color gradient', async ({
	page,
}) => {
	await page.route('https://api.frc-colors.com/v1/team/*', (route) =>
		route.fulfill({ json: { primaryHex: '#7c3aed' } }),
	);
	await page.goto('/dashboard/forms');
	const search = page.getByRole('searchbox');
	await search.fill('No matching form 823');
	const field = await search.boundingBox();
	const art = await page.locator('.illustrated-empty-state img').boundingBox();
	expect(art!.y - (field!.y + field!.height)).toBeGreaterThanOrEqual(30);
	expect(art!.width).toBe(341);
	expect(art!.height).toBe(125);
	await page.screenshot({ path: '/tmp/lovat-empty-lowered.png' });
	await page.goto('/dashboard/home');
	const card = page.locator('.leaders .team-row').first();
	await expect
		.poll(() =>
			card.evaluate((node) =>
				getComputedStyle(node).getPropertyValue('--team-primary'),
			),
		)
		.toBe('#7c3aed');
	expect(
		await card.evaluate((node) => getComputedStyle(node).backgroundImage),
	).toContain('linear-gradient');
	await page.screenshot({ path: '/tmp/lovat-team-gradients.png' });
});

test('profile gradient extends through the top device safe area', async ({
	page,
}) => {
	await page.goto('/dashboard/members/profile/self');
	await expect(page.locator('.workspace-page.wash')).toBeVisible();
	await expect(page.locator('html')).toHaveCSS(
		'background-color',
		'rgb(43, 37, 52)',
	);
	await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
		'content',
		'#2b2534',
	);

	await page.addStyleTag({
		content: '.design-viewport {padding-top:47px!important}',
	});
	await page.evaluate(() => window.dispatchEvent(new Event('resize')));
	const viewport = page.locator('.design-viewport');
	expect(
		await viewport.evaluate((node) => getComputedStyle(node).backgroundImage),
	).toContain('linear-gradient');
	expect(
		await page
			.locator('.workspace-page.wash')
			.evaluate((node) => getComputedStyle(node).backgroundColor),
	).toBe('rgba(0, 0, 0, 0)');
	await page.screenshot({ path: '/tmp/lovat-profile-gradient-top.png' });
});

test('picklist teams reorder by touch drag and the saved order survives reload', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists');
	await page
		.getByRole('button', { name: 'Create picklist', exact: true })
		.click();
	await page
		.getByRole('textbox', { name: 'Name', exact: true })
		.fill('Touch reorder');
	await page
		.getByRole('button', { name: 'Create Picklist', exact: true })
		.click();
	await page
		.getByRole('button', { name: 'Picklist settings', exact: true })
		.click();
	await page
		.getByRole('button', { name: 'Unlock Picklist', exact: true })
		.click();
	await page
		.getByRole('dialog')
		.getByRole('button', { name: 'Unlock', exact: true })
		.click();
	const rows = page.locator('table.unlocked tbody tr');
	const original = await rows.evaluateAll((nodes) =>
		nodes.map((node) => (node as HTMLElement).dataset.team),
	);
	const handle = page.getByRole('button', {
		name: `Drag team ${original[0]} to reorder`,
	});
	const from = await handle.boundingBox();
	const to = await rows.nth(2).boundingBox();
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Emulation.setTouchEmulationEnabled', {
		enabled: true,
		maxTouchPoints: 1,
	});
	await cdp.send('Input.dispatchTouchEvent', {
		type: 'touchStart',
		touchPoints: [
			{ x: from!.x + from!.width / 2, y: from!.y + from!.height / 2 },
		],
	});
	await cdp.send('Input.dispatchTouchEvent', {
		type: 'touchMove',
		touchPoints: [{ x: from!.x + from!.width / 2, y: to!.y + to!.height / 2 }],
	});
	await cdp.send('Input.dispatchTouchEvent', {
		type: 'touchEnd',
		touchPoints: [],
	});
	await expect(rows.nth(2)).toHaveAttribute('data-team', original[0]!);
	await page.getByRole('button', { name: 'Save order', exact: true }).click();
	await page.reload();
	await expect(rows.nth(2)).toHaveAttribute('data-team', original[0]!);
	const saved = await rows.evaluateAll((nodes) =>
		nodes.map((node) => (node as HTMLElement).dataset.team),
	);
	const nextHandle = page.getByRole('button', {
		name: `Drag team ${saved[0]} to reorder`,
	});
	const start = await nextHandle.boundingBox(),
		target = await rows.nth(3).boundingBox();
	await cdp.send('Input.dispatchTouchEvent', {
		type: 'touchStart',
		touchPoints: [{ x: start!.x + 10, y: start!.y + 20 }],
	});
	await cdp.send('Input.dispatchTouchEvent', {
		type: 'touchMove',
		touchPoints: [{ x: start!.x + 10, y: target!.y + target!.height / 2 }],
	});
	await cdp.send('Input.dispatchTouchEvent', {
		type: 'touchCancel',
		touchPoints: [],
	});
	await expect
		.poll(() =>
			rows.evaluateAll((nodes) =>
				nodes.map((node) => (node as HTMLElement).dataset.team),
			),
		)
		.toEqual(saved);
	await page.screenshot({ path: '/tmp/lovat-picklist-touch-drag.png' });
});
