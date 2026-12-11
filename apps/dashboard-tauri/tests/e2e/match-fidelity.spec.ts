import { test, expect } from '@playwright/test';
test('forecast avoids fabricated rows and provides Figma tabs and team search', async ({
	page,
}) => {
	await page.goto('/dashboard/strategy/rankings');
	await expect(
		page.getByRole('heading', { name: 'Predicted Rankings', exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole('button', { name: 'RPs', exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole('button', { name: 'Record', exact: true }),
	).toBeVisible();
	await expect(page.locator('.forecast-team').first()).toBeVisible();
	await page
		.getByRole('button', { name: 'Search rankings', exact: true })
		.click();
	await page.getByRole('searchbox', { name: 'Search rankings' }).fill('8033');
	await expect(page.locator('.forecast-team').first()).toContainText('8033');
	await page.screenshot({ path: '/tmp/lovat-polish-rankings.png' });
});
test('predictor team picker keeps branded result cards', async ({ page }) => {
	await page.goto('/dashboard/strategy/predictor');
	await page.getByRole('button', { name: 'R1: Choose team' }).click();
	const dialog = page.getByRole('dialog', { name: 'Select team' });
	await expect(dialog).toBeVisible();
	await dialog.getByRole('searchbox').fill('8033');
	const option = dialog.locator('.team-option').filter({ hasText: '8033' });
	await expect(option).toBeVisible();
	await expect(option).toHaveAttribute('data-team-card', '');
	await expect(option).toHaveCSS('background-image', 'none');
	await page.screenshot({ path: '/tmp/lovat-polish-predictor-picker.png' });
	await option.click();
	const slot = page.getByRole('button', { name: 'R1: 8033' });
	await expect(slot).toBeVisible();
	await expect(slot).toHaveCSS('background-image', 'none');
	await expect(page.locator('.prediction-bar')).toHaveCSS(
		'background-image',
		'none',
	);
});
test('pre-match uses the designed prediction, fuel and rank sections', async ({
	page,
}) => {
	await page.goto('/dashboard/matches/pre/blue?match=2026casnf_qm1');
	await expect(
		page.getByRole('heading', { name: 'Predicted Fuel', exact: true }),
	).toBeVisible();
	await expect(page.locator('.prediction-bar')).toBeVisible();
	await expect(page.locator('.match-team-card')).toHaveCount(6);
	await expect(
		page.getByRole('heading', { name: 'Predicted Ranking Change' }),
	).toBeVisible();
	await expect(
		page.getByRole('button', { name: /Predict this match/ }),
	).toHaveCount(0);
	await page.addStyleTag({
		content: '.design-viewport {padding-top:47px!important}',
	});
	const red = page.getByRole('tab', { name: 'Red', exact: true });
	const blue = page.getByRole('tab', { name: 'Blue', exact: true });
	await expect(blue).toHaveAttribute('aria-selected', 'true');
	await red.click();
	await expect(red).toHaveAttribute('aria-selected', 'true');
	await expect(page.locator('html')).toHaveAttribute('data-alliance', 'red');
	await expect(page.locator('html')).toHaveCSS(
		'background-image',
		/linear-gradient/,
	);
	await expect(page.locator('.prediction-bar')).toHaveCSS(
		'background-image',
		'none',
	);
	await expect(page.locator('.match-team-card').first()).toHaveCSS(
		'background-image',
		'none',
	);
	await expect(page.locator('.match-pinned')).toHaveCSS('position', 'sticky');
	await page.screenshot({ path: '/tmp/lovat-figma-pre-match.png' });
});
test('five Figma boards keep transition drawings through reload', async ({
	page,
}) => {
	await page.goto('/dashboard/strategy');
	await page.getByRole('button', { name: /8033’s next match/ }).click();
	await page.getByRole('button', { name: 'Whiteboards', exact: true }).click();
	const boards = page.locator('.phase-board');
	await expect(boards).toHaveCount(5);
	await expect(boards).toHaveText([
		'Auto',
		'Transition',
		'Inactive',
		'Active',
		'Endgame',
	]);
	await page.screenshot({ path: '/tmp/lovat-figma-five-boards.png' });
	await page
		.getByRole('button', { name: 'Transition whiteboard', exact: true })
		.click();
	const field = page.getByRole('img', {
		name: 'Match whiteboard',
		exact: true,
	});
	await field.click({ position: { x: 40, y: 80 }, trial: true });
	const b = await field.boundingBox();
	await page.mouse.move(b!.x + 40, b!.y + 80);
	await page.mouse.down();
	await page.mouse.move(b!.x + 180, b!.y + 180, { steps: 6 });
	await page.mouse.up();
	await expect(field.locator('path')).toHaveCount(1);
	await page.reload();
	await expect(field.locator('path')).toHaveCount(1);
});
test('coverage legend is centered with a blurred backdrop', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting');
	await page.getByRole('button', { name: 'Coverage legend' }).first().click();
	const dialog = page.getByRole('dialog', { name: 'How to read this table' });
	await expect(dialog).toBeVisible();
	const b = await dialog.boundingBox();
	expect(b!.x + b!.width / 2).toBeCloseTo(393 / 2, 0);
	expect(b!.y + b!.height / 2).toBeCloseTo(852 / 2, 0);
	expect(
		await dialog.evaluate(
			(n) => getComputedStyle(n, '::backdrop').backdropFilter,
		),
	).toBe('blur(5px)');
});

test('Quick Whiteboard opens the drawing field directly', async ({ page }) => {
	await page.goto('/dashboard/strategy');
	await page.getByRole('button', { name: /Quick Whiteboard/ }).click();
	await expect(
		page.getByRole('img', { name: 'Match whiteboard', exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole('button', { name: 'Whiteboards', exact: true }),
	).toHaveCount(0);
	await page
		.getByRole('button', { name: 'Exit whiteboard', exact: true })
		.click();
	await expect(
		page.getByRole('button', { name: /Quick Whiteboard/ }),
	).toBeVisible();
});
