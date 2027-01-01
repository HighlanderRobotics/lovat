import { expect, test } from '@playwright/test';

test('desktop Match Schedule has mirrored, horizontal alliance rows and a working match search', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 820 });
	await page.goto('/dashboard/scouting/matches');
	await page
		.getByRole('searchbox', { name: 'Filter by team or match' })
		.fill('Q54');
	const row = page.locator('[data-desktop-match-row]:visible');
	await expect(row).toHaveCount(1);
	await expect(row).toContainText('Qualification 54');
	await expect(row).toContainText('FINAL');
	const [blue, red, chevron] = await Promise.all([
		row.locator('.alliance.blue').boundingBox(),
		row.locator('.alliance.red').boundingBox(),
		row.getByRole('button', { name: 'Open Qualification 54' }).boundingBox(),
	]);
	expect(blue && red && chevron).toBeTruthy();
	expect(blue!.width).toBeGreaterThan(230);
	expect(red!.x).toBeGreaterThan(blue!.x + blue!.width);
	expect(Math.abs(red!.y - blue!.y)).toBeLessThan(2);
	expect(chevron!.x).toBeGreaterThan(red!.x + red!.width);
	expect(chevron!.y).toBeLessThan(red!.y + red!.height);
	await row.getByRole('button', { name: 'Open Qualification 54' }).click();
	await expect(page).toHaveURL(/\/dashboard\/matches\/post\/blue/);
	await expect(
		page.getByRole('heading', { name: 'Official breakdown' }),
	).toBeVisible();
	await expect(
		page.getByRole('heading', { name: 'Fuel scored' }),
	).toBeVisible();
	await page.getByRole('tab', { name: 'Red' }).click();
	await expect(page.getByRole('tab', { name: 'Red' })).toHaveAttribute(
		'aria-selected',
		'true',
	);
});

test('desktop Team Lookup keeps team sections and reuses the schedule row; narrow keeps the original card', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 820 });
	await page.goto('/dashboard/team-lookup/matches?team=8033');
	await expect(
		page.getByRole('heading', { name: 'Team Lookup' }),
	).toBeVisible();
	await expect(
		page.getByRole('button', { name: 'Matches', exact: true }),
	).toHaveAttribute('aria-pressed', 'true');
	await expect(
		page.locator('[data-desktop-match-row]:visible').first(),
	).toContainText('8033');
	await page.setViewportSize({ width: 393, height: 852 });
	await expect(
		page.getByRole('button', { name: 'Matches', exact: true }),
	).toHaveCount(1);
	await expect(
		page.getByRole('button', { name: 'Overview', exact: true }),
	).toHaveCount(1);
	await expect(page.locator('.desktop-sections')).toBeHidden();
	await expect(
		page.getByRole('img', { name: 'Team 8033 robot' }),
	).toBeVisible();
	await expect(page.locator('[data-desktop-match-row]:visible')).toHaveCount(0);
	await expect(
		page.locator('.team-lookup-match .match-heading').first(),
	).toBeVisible();
});
