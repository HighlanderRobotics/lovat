import { test, expect } from '@playwright/test';

test('rankings preserves mode and search through team lookup', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/rankings/score');
	await expect(page.getByRole('heading', { name: 'Teams' })).toBeVisible();
	await expect(
		page.getByRole('tab', { name: 'Average Score', exact: true }),
	).toHaveAttribute('aria-selected', 'true');
	await page.getByRole('button', { name: 'Search teams' }).click();
	await page.getByRole('searchbox', { name: 'Search teams' }).fill('8033');
	await page
		.getByRole('button', { name: /8033 - Highlander Robotics/ })
		.click();
	await expect(
		page.getByRole('heading', { name: 'Team Lookup' }),
	).toBeVisible();
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(
		page.getByRole('searchbox', { name: 'Search teams' }),
	).toHaveValue('8033');
	await expect(
		page.getByRole('tab', { name: 'Average Score', exact: true }),
	).toHaveAttribute('aria-selected', 'true');
	await page
		.getByRole('searchbox', { name: 'Search teams' })
		.fill('no such team');
	await expect(
		page.getByText('No matching teams.', { exact: true }),
	).toBeVisible();
	await page.getByRole('button', { name: 'Clear search', exact: true }).click();
	await expect(
		page.getByRole('button', { name: /8033 - Highlander Robotics/ }),
	).toBeVisible();
	await page.getByRole('tab', { name: 'Record', exact: true }).click();
	await expect(page).toHaveURL(/rankings\/record$/);
	await expect(
		page.getByRole('tab', { name: 'Record', exact: true }),
	).toHaveAttribute('aria-selected', 'true');
});

test('unpublished rankings are distinct from an empty search', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/rankings?scenario=empty');
	await expect(
		page.getByText('Official rankings have not been published.', {
			exact: true,
		}),
	).toBeVisible();
	await expect(
		page.getByRole('button', { name: 'Clear search', exact: true }),
	).toHaveCount(0);
	await page.getByRole('tab', { name: 'Average Score', exact: true }).click();
	await expect(
		page.getByText('Average scores are unavailable for this event.', {
			exact: true,
		}),
	).toBeVisible();
});

test('rankings fits phone widths and retains official values on refresh', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/rankings?latency=250');
	const row = page.getByRole('button', { name: /8033 - Highlander Robotics/ });
	await expect(row.locator('.logo img')).toHaveAttribute(
		'src',
		'/design-assets/3249a.png',
	);
	const before = await row.innerText();
	const body = page.getByRole('region', { name: 'Tournament rankings' });
	await body.dispatchEvent('touchstart', {
		touches: [{ identifier: 1, clientX: 100, clientY: 100 }],
	});
	await body.dispatchEvent('touchend', {
		changedTouches: [{ identifier: 1, clientX: 100, clientY: 190 }],
	});
	await expect(body.locator('.mg2-loading-skeleton').first()).toBeVisible();
	await expect(row).toHaveText(before, { useInnerText: true });
	const selector = await page
		.getByRole('tablist', { name: 'Ranking mode' })
		.boundingBox();
	const firstRow = await body.locator('.team-row').first().boundingBox();
	expect(firstRow!.height).toBeCloseTo(53, 0);
	expect(firstRow!.y - (selector!.y + selector!.height)).toBeCloseTo(10, 0);
	for (const width of [320, 393, 430]) {
		await page.setViewportSize({ width, height: 852 });
		await expect
			.poll(() =>
				page
					.locator('.rankings-body')
					.evaluate((el) => el.scrollWidth <= el.clientWidth),
			)
			.toBe(true);
		await page.screenshot({ path: `test-results/rankings-${width}.png` });
	}
});

test('ranking mode changes replace the route so Back returns Home', async ({
	page,
}) => {
	await page.goto('/dashboard/home');
	await page.getByRole('button', { name: 'Teams', exact: true }).click();
	await page.getByRole('tab', { name: 'Average Score', exact: true }).click();
	await page.getByRole('tab', { name: 'Record', exact: true }).click();
	await page.getByRole('tab', { name: 'Official Rank', exact: true }).click();
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(page).toHaveURL(/dashboard\/home$/);
});
