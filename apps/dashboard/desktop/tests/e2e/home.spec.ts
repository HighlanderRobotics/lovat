import { test, expect } from '@playwright/test';

test('Home uses complete roster search and preserves the page beneath it', async ({
	page,
}) => {
	await page.goto('/dashboard/home');
	const body = page.locator('.home-body');
	await expect(
		page.getByText('CA District San Francisco Event', { exact: true }),
	).toBeVisible();
	await expect(page.locator('.home-body .team-row')).toHaveCount(4);
	await body.evaluate((el) => (el.scrollTop = 120));
	const position = await body.evaluate((el) => el.scrollTop);
	await page.getByRole('button', { name: 'search', exact: true }).click();
	const input = page.getByRole('combobox', { name: 'Search teams' });
	await expect(input).toBeFocused();
	await input.fill('Drew Robotics');
	await expect(
		page.getByRole('option', { name: /8852 - Drew Robotics/ }),
	).toBeVisible();
	await expect(page).toHaveURL(/\/dashboard\/home$/);
	await page.getByRole('button', { name: 'Clear search', exact: true }).click();
	await expect(input).toHaveValue('');
	await input.fill('8033');
	await input.press('Escape');
	await expect(input).toHaveCount(0);
	expect(await body.evaluate((el) => el.scrollTop)).toBe(position);
	await page.getByRole('button', { name: 'search', exact: true }).click();
	await expect(
		page.getByRole('combobox', { name: 'Search teams' }),
	).toHaveValue('');
	await page.getByRole('combobox', { name: 'Search teams' }).fill('8033');
	await page.getByRole('combobox', { name: 'Search teams' }).press('ArrowDown');
	await page.getByRole('combobox', { name: 'Search teams' }).press('Enter');
	await expect(
		page.getByRole('heading', { name: 'Team Lookup' }),
	).toBeVisible();
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(
		page.getByRole('heading', { name: 'Lovat', exact: true }),
	).toBeVisible();
	expect(await page.locator('.home-body').evaluate((el) => el.scrollTop)).toBe(
		position,
	);
});

test('unpublished rankings do not hide the event roster', async ({ page }) => {
	await page.goto('/dashboard/home?scenario=unranked');
	await expect(
		page.getByText('Official rankings have not been published.', {
			exact: true,
		}),
	).toBeVisible();
	await page.getByRole('button', { name: 'search', exact: true }).click();
	await page.getByRole('combobox', { name: 'Search teams' }).fill('highlander');
	await expect(
		page.getByRole('option', { name: /8033 - Highlander Robotics/ }),
	).toBeVisible();
});

test('missing directory is not presented as a definitive empty search', async ({
	page,
}) => {
	await page.goto('/dashboard/home?scenario=roster-failure');
	await page.getByRole('button', { name: 'search', exact: true }).click();
	await page.getByRole('combobox', { name: 'Search teams' }).fill('anything');
	await expect(
		page.getByText(
			'Team directory unavailable. Search results may be incomplete.',
			{ exact: true },
		),
	).toBeVisible();
	await expect(
		page.getByText('No matching teams', { exact: true }),
	).toHaveCount(0);
	await expect(
		page.getByRole('button', { name: 'Retry team directory' }),
	).toBeVisible();
});

test('no selected tournament can be recovered through the existing picker', async ({
	page,
}) => {
	await page.goto('/dashboard/home?scenario=no-event');
	await expect(
		page.getByRole('heading', { name: 'No tournament selected' }),
	).toBeVisible();
	await page
		.getByRole('button', { name: 'Choose tournament', exact: true })
		.click();
	await page
		.getByRole('button', { name: /CA District San Francisco Event/ })
		.click();
	await page
		.getByRole('button', { name: 'Apply changes', exact: true })
		.click();
	await expect(
		page.getByText('CA District San Francisco Event', { exact: true }),
	).toBeVisible();
	await expect(page.locator('.home-body .team-row')).toHaveCount(4);
});

test('no team association never follows the sample team', async ({ page }) => {
	await page.goto('/dashboard/home?scenario=no-team');
	await expect(
		page.getByText('No competition team is associated with your account.', {
			exact: true,
		}),
	).toBeVisible();
	await expect(page.getByText('Up next for 8033', { exact: true })).toHaveCount(
		0,
	);
	await expect(page.locator('.home-body .team-row')).toHaveCount(4);
});

test('Home opens the schedule from Matches and the match page from a card', async ({
	page,
}) => {
	await page.goto('/dashboard/home');
	const card = page.getByRole('article', { name: /Q57, Up next for 8033/ });
	await expect(card).toBeVisible();
	await card.getByRole('button', { name: /Open Q57 match page/ }).click();
	await expect(page).toHaveURL(
		/matches\/pre\/(blue|red)\?match=2026casnf_qm57/,
	);
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(
		page.getByRole('heading', { name: 'Lovat', exact: true }),
	).toBeVisible();
	await page.getByRole('button', { name: 'Matches', exact: true }).click();
	await expect(page).toHaveURL(/\/dashboard\/scouting\/matches$/);
});

test('Home keeps mobile geometry during refresh and search', async ({
	page,
}) => {
	for (const width of [320, 393, 430]) {
		await page.setViewportSize({ width, height: 852 });
		await page.goto('/dashboard/home');
		await expect(
			page.getByRole('heading', { name: 'Lovat', exact: true }),
		).toBeVisible();
		await page.locator('.home-body').dispatchEvent('touchstart', {
			touches: [{ identifier: 1, clientY: 100 }],
		});
		await page.locator('.home-body').dispatchEvent('touchend', {
			changedTouches: [{ identifier: 1, clientY: 190 }],
		});
		await expect(page.locator('.home-body .team-row')).toHaveCount(4);
		const bottomRow = await page
			.locator('.home-body .team-row')
			.last()
			.boundingBox();
		const dock = await page
			.getByRole('navigation', { name: 'Dashboard navigation' })
			.boundingBox();
		expect(bottomRow!.y + bottomRow!.height).toBeLessThanOrEqual(dock!.y);
		await expect
			.poll(() =>
				page
					.locator('.home-body')
					.evaluate((el) => el.scrollWidth <= el.clientWidth),
			)
			.toBe(true);
		await page.screenshot({ path: `test-results/home-${width}.png` });
		await page.getByRole('button', { name: 'search', exact: true }).click();
		await page.getByRole('combobox', { name: 'Search teams' }).fill('8033');
		await expect(page.getByRole('option', { name: /8033/ })).toBeVisible();
		await page.screenshot({ path: `test-results/home-search-${width}.png` });
	}
});
