import { expect, test } from '@playwright/test';

test('Overview score chart scrubs by match without leaving Team Lookup', async ({
	page,
}) => {
	await page.goto('/dashboard/team-lookup?team=8033&source=2026casnf');
	await page.getByRole('button', { name: 'Overview', exact: true }).click();
	const chart = page.getByRole('slider', {
		name: 'Qualification scores by match',
	});
	await chart.scrollIntoViewIfNeeded();
	const bounds = (await chart.boundingBox())!;
	const route = page.url();
	const y = bounds.y + bounds.height * 0.4;

	await page.mouse.move(bounds.x + bounds.width * 0.1, y);
	await page.mouse.down();
	await expect(chart).toHaveAttribute('aria-valuenow', '1');
	const first = (await chart.getAttribute('aria-valuetext'))!;
	expect(first).toMatch(
		/Qualification \d+, Alliance: [\d,.]+, Opponent: [\d,.]+/,
	);
	await page.mouse.move(bounds.x + bounds.width * 0.75, y, { steps: 5 });
	await expect(chart).not.toHaveAttribute('aria-valuetext', first);
	await page.mouse.up();
	await expect(page).toHaveURL(route);
	await chart.press('Home');
	await expect(chart).toHaveAttribute('aria-valuetext', first);
	await chart.press('ArrowRight');
	await expect(chart).toHaveAttribute('aria-valuenow', '2');
});

test.describe('touch chart gestures', () => {
	test.use({
		viewport: { width: 393, height: 700 },
		hasTouch: true,
		isMobile: true,
	});

	test('a horizontal swipe inspects matches and leaves vertical panning enabled', async ({
		page,
	}) => {
		await page.goto('/dashboard/team-lookup?team=8033&source=2026casnf');
		await page.getByRole('button', { name: 'Overview', exact: true }).click();
		const chart = page.getByRole('slider', {
			name: 'Qualification scores by match',
		});
		await chart.scrollIntoViewIfNeeded();
		const bounds = (await chart.boundingBox())!;
		const cdp = await page.context().newCDPSession(page);
		const x = bounds.x + bounds.width * 0.1;
		const y = bounds.y + bounds.height * 0.45;
		await cdp.send('Input.dispatchTouchEvent', {
			type: 'touchStart',
			touchPoints: [{ x, y }],
		});
		await expect(chart).toHaveAttribute('aria-valuenow', '1');
		await cdp.send('Input.dispatchTouchEvent', {
			type: 'touchMove',
			touchPoints: [{ x: bounds.x + bounds.width * 0.7, y }],
		});
		await expect(chart).not.toHaveAttribute('aria-valuenow', '1');
		await cdp.send('Input.dispatchTouchEvent', {
			type: 'touchEnd',
			touchPoints: [],
		});
		await expect(chart).toHaveCSS('touch-action', 'pan-y pinch-zoom');
		await expect(page).toHaveURL(/team-lookup/);
	});
});
