import { expect, test } from '@playwright/test';

test('8033-002: post-match loading and the score are mutually exclusive, then show each official bonus', async ({
	page,
}) => {
	await page.goto(
		'/dashboard/matches/post/blue?match=2026casnf_qm15&latency=650',
	);
	const loading = page.getByRole('status', {
		name: 'Loading match',
		exact: true,
	});
	const score = page.locator('.official-score');
	await expect(loading).toBeVisible();
	await expect(score).toHaveCount(0);
	await expect(score).toBeVisible();
	await expect(loading).toHaveCount(0);

	const red = score.getByRole('group', { name: 'Red bonus ranking points' });
	const blue = score.getByRole('group', { name: 'Blue bonus ranking points' });
	await expect(
		red.getByRole('img', { name: 'Supercharged: earned' }),
	).toBeVisible();
	await expect(
		blue.getByRole('img', { name: 'Supercharged: not earned' }),
	).toBeVisible();
	const markers = score.locator('.rp-circle');
	const bounds = await markers.evaluateAll((circles) =>
		circles.map((circle) => {
			const { width, height, y } = circle.getBoundingClientRect();
			return { width, height, y };
		}),
	);
	expect(bounds).toHaveLength(6);
	expect(bounds[0]!.width).toBeGreaterThan(0);
	expect(bounds[0]!.width).toBe(bounds[0]!.height);
	expect(new Set(bounds.map((box) => JSON.stringify(box))).size).toBe(1);
	await expect(red.getByRole('img')).toHaveCount(3);
	await expect(blue.getByRole('img')).toHaveCount(3);
	await page.getByRole('tab', { name: 'Red', exact: true }).click();
	await expect(red.getByRole('img')).toHaveCount(3);
	await expect(loading).toHaveCount(0);
});

test('8033-003: Alliances uses the same refresh icon and busy behavior as Match Schedule', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/matches');
	const scheduleRefresh = page.getByRole('button', {
		name: 'Refresh match schedule',
	});
	const iconPath = await scheduleRefresh.locator('img').getAttribute('src');
	await page.goto('/dashboard/alliances?latency=650');
	const refresh = page.getByRole('button', {
		name: 'Refresh alliances',
		exact: true,
	});
	const icon = refresh.locator('img');
	const empty = page.getByText('Alliance selections haven’t been posted');
	const loading = page.getByRole('status', { name: 'Loading alliances' });
	await expect(refresh).toBeEnabled();
	await expect(icon).toHaveAttribute('src', iconPath!);
	await expect(empty).toBeVisible();
	await refresh.press('Enter');
	await expect(refresh).toBeDisabled();
	await expect(icon).toHaveCSS('animation-duration', '0.8s');
	await expect(loading).toBeVisible();
	await expect(empty).toHaveCount(0);
	await expect(refresh).toBeEnabled();
	await expect(loading).toHaveCount(0);
	await expect(empty).toBeVisible();

	await page.emulateMedia({ reducedMotion: 'reduce' });
	await refresh.click();
	await expect(refresh).toBeDisabled();
	await expect(icon).toHaveCSS('animation-name', 'none');
	await expect(icon).toHaveCSS('opacity', '0.5');
	await expect(refresh).toBeEnabled();
});

test('8033-006: Unassigned Forms rows keep an optically lighter stroke at the same size', async ({
	page,
	request,
}) => {
	await page.goto('/dashboard/forms');
	await page.getByRole('button', { name: /DCMP Pit Scouting/ }).click();
	await page.getByRole('button', { name: 'Assignments', exact: true }).click();
	await page.getByRole('button', { name: 'Unassigned', exact: true }).click();
	const status = page
		.locator('img[src="/design-assets/team-unassigned.svg"]')
		.first();
	await expect(status).toBeVisible();
	const paths = [
		'/design-assets/team-unassigned.svg',
		'/design-assets/0026c.svg',
		'/design-assets/a82d2.svg',
	];
	const assets = await Promise.all(
		paths.map(async (path) => {
			const response = await request.get(path);
			expect(response.ok()).toBe(true);
			return response.text();
		}),
	);
	const styles = await page.evaluate(
		(assets) =>
			assets.map((svg) => {
				const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
				const path = doc.querySelector('path')!;
				const g = path.closest('g');
				return {
					viewBox: doc.documentElement.getAttribute('viewBox'),
					strokeWidth:
						path.getAttribute('stroke-width') ??
						g?.getAttribute('stroke-width') ??
						'1',
					stroke: path.getAttribute('stroke') ?? g?.getAttribute('stroke'),
				};
			}),
		assets,
	);
	const [unassigned, ...peers] = styles;
	expect(unassigned).toBeDefined();
	for (const peer of peers) {
		expect(unassigned!.viewBox).toBe(peer.viewBox);
		expect(unassigned!.stroke).toBe(peer.stroke);
		expect(Number(unassigned!.strokeWidth)).toBeLessThan(
			Number(peer.strokeWidth),
		);
	}
});

test('8033-007: Favorite team uses the Dashboard’s Lucide star and keeps its selected state', async ({
	page,
	request,
}) => {
	await page.goto('/dashboard/team-lookup?source=regional');
	const favorite = page.getByRole('button', {
		name: 'Favorite team',
		exact: true,
	});
	const star = favorite.locator('svg path');
	const response = await request.get('/design-assets/491f1.svg');
	expect(response.ok()).toBe(true);
	const expectedPath = await page.evaluate(
		(svg) =>
			new DOMParser()
				.parseFromString(svg, 'image/svg+xml')
				.querySelector('path')
				?.getAttribute('d'),
		await response.text(),
	);
	await expect(star).toHaveAttribute('d', expectedPath!);
	await expect(star).toHaveAttribute('stroke-width', '1.35');
	const number = favorite.locator('..');
	await expect(number).toHaveText('8033');
	await expect(number).toHaveCSS('align-items', 'center');
	const line = (await number.boundingBox())!;
	const button = (await favorite.boundingBox())!;
	expect(
		Math.abs(line.y + line.height / 2 - (button.y + button.height / 2)),
	).toBeLessThan(1);

	await expect(star).toHaveAttribute('fill', 'none');
	await favorite.click();
	await expect(favorite).toHaveAttribute('aria-pressed', 'true');
	await expect(star).toHaveAttribute('fill', 'currentColor');
	await favorite.click();
	await expect(favorite).toHaveAttribute('aria-pressed', 'false');
});

test('8033-008: Picklist weights have a tick for every step and give feedback only on a changed value', async ({
	page,
}) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'vibrate', {
			value: (duration: number) => {
				document.body.dataset.selectionPulses = String(
					Number(document.body.dataset.selectionPulses ?? 0) + 1,
				);
				document.body.dataset.selectionDuration = String(duration);
				return true;
			},
		});
	});
	await page.goto('/dashboard/picklists/create');
	const slider = page.getByRole('slider').first();
	const row = slider.locator('xpath=ancestor::label[1]');
	const rail = row.locator('.weight-rail');
	const ticks = rail.locator('.weight-ticks > span');
	const thumb = rail.locator('.weight-thumb');
	const fill = rail.locator('.weight-fill');
	await expect(slider).toHaveValue('3');
	await expect(ticks).toHaveCount(11);
	await expect(ticks.nth(3)).toHaveClass(/\bactive\b/);
	await expect(ticks.nth(0)).toBeVisible();
	await expect(ticks.nth(10)).toBeVisible();
	const inputBounds = (await slider.boundingBox())!;
	const railBounds = (await rail.boundingBox())!;
	const centerX = (box: { x: number; width: number }) => box.x + box.width / 2;
	const centerY = (box: { y: number; height: number }) =>
		box.y + box.height / 2;
	const center = centerY(railBounds);
	expect(inputBounds.height).toBeGreaterThanOrEqual(44);
	expect(Math.abs(centerY(inputBounds) - center)).toBeLessThan(1);
	await expect(ticks.nth(3)).toHaveCSS('visibility', 'hidden');
	for (let index = 0; index <= 10; index++) {
		const bounds = (await ticks.nth(index).boundingBox())!;
		expect(Math.abs(centerY(bounds) - center)).toBeLessThan(1);
		expect(
			Math.abs(
				centerX(bounds) - (railBounds.x + (index * railBounds.width) / 10),
			),
		).toBeLessThan(1);
	}
	async function expectThumbAt(index: number) {
		const thumbBounds = (await thumb.boundingBox())!;
		const tickBounds = (await ticks.nth(index).boundingBox())!;
		const fillBounds = (await fill.boundingBox())!;
		expect(thumbBounds.width).toBeGreaterThan(thumbBounds.height);
		expect(Math.abs(centerY(thumbBounds) - center)).toBeLessThan(1);
		expect(Math.abs(centerX(thumbBounds) - centerX(tickBounds))).toBeLessThan(
			1,
		);
		expect(
			Math.abs(fillBounds.x + fillBounds.width - centerX(thumbBounds)),
		).toBeLessThan(1);
	}
	await expectThumbAt(3);

	await expect(page.locator('body')).not.toHaveAttribute(
		'data-selection-pulses',
	);
	await page.getByRole('textbox', { name: 'Name', exact: true }).focus();
	await page.keyboard.press('Tab');
	await expect(slider).toBeFocused();
	await expect(thumb).toHaveCSS('outline-style', 'solid');
	await page.keyboard.press('ArrowRight');
	await expect(slider).toHaveValue('4');
	await expect(row.locator('output')).toHaveText('4');
	await expect(ticks.nth(4)).toHaveClass(/\bactive\b/);
	await expectThumbAt(4);
	await expect(page.locator('body')).toHaveAttribute(
		'data-selection-pulses',
		'1',
	);
	await expect(page.locator('body')).toHaveAttribute(
		'data-selection-duration',
		'8',
	);
	await slider.press('End');
	await slider.press('ArrowRight');
	await expect(slider).toHaveValue('10');
	await expectThumbAt(10);
	await expect(page.locator('body')).toHaveAttribute(
		'data-selection-pulses',
		'2',
	);
	// Click the visual position rather than relying only on keyboard input.
	await page.mouse.click(railBounds.x, center);
	await expect(slider).toHaveValue('0');
	await expectThumbAt(0);
	await expect(page.locator('body')).toHaveAttribute(
		'data-selection-pulses',
		'3',
	);
});
