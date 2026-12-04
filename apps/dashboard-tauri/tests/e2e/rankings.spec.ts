import { test, expect } from '@playwright/test';

test('rankings preserves mode and search through team lookup', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/rankings/score');
	await expect(
		page.getByRole('heading', { name: 'Team Rankings' }),
	).toBeVisible();
	await expect(
		page.getByRole('button', { name: 'Average Score', exact: true }),
	).toHaveAttribute('aria-pressed', 'true');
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
		page.getByRole('button', { name: 'Average Score', exact: true }),
	).toHaveAttribute('aria-pressed', 'true');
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
	await page.getByRole('button', { name: 'Record', exact: true }).click();
	await expect(page).toHaveURL(/rankings\/record$/);
	await expect(
		page.getByRole('button', { name: 'Record', exact: true }),
	).toHaveAttribute('aria-pressed', 'true');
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
	await page
		.getByRole('button', { name: 'Average Score', exact: true })
		.click();
	await expect(
		page.getByText('Average scores are unavailable for this event.', {
			exact: true,
		}),
	).toBeVisible();
});

test('rankings fits phone widths and retains official values on refresh', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/rankings');
	const row = page.getByRole('button', { name: /8033 - Highlander Robotics/ });
	await expect(row.locator('img')).toHaveAttribute(
		'src',
		'/design-assets/3249a.png',
	);
	const before = await row.innerText();
	await page
		.getByRole('button', { name: 'Refresh rankings', exact: true })
		.click();
	await expect(row).toHaveText(before, { useInnerText: true });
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
