import { expect, test } from '@playwright/test';

test('desktop Home uses a left rail and full-width matches above the team columns', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 820 });
	await page.goto('/dashboard/home');
	const rail = page.getByRole('navigation', {
		name: 'Desktop Dashboard navigation',
	});
	await expect(
		rail.getByRole('button', { name: 'Home', exact: true }),
	).toHaveAttribute('aria-current', 'page');
	await expect(
		page.getByRole('navigation', { name: 'Dashboard navigation', exact: true }),
	).toHaveCount(0);
	const [nav, matches, teams, hero] = await Promise.all([
		page
			.getByRole('complementary', { name: 'Dashboard sidebar' })
			.boundingBox(),
		page.getByRole('region', { name: 'Matches', exact: true }).boundingBox(),
		page.getByRole('region', { name: 'Teams', exact: true }).boundingBox(),
		page.locator('.event-hero').boundingBox(),
	]);
	expect(nav && matches && teams && hero).toBeTruthy();
	expect(nav!.x).toBeLessThan(3);
	expect(matches!.x).toBeGreaterThan(nav!.x + nav!.width);
	expect(teams!.x - matches!.x).toBeGreaterThan(300);
	// Match rows now span the content canvas so all six teams stay readable.
	expect(Math.abs(matches!.x - hero!.x)).toBeLessThan(2);
	expect(Math.abs(matches!.width - hero!.width)).toBeLessThan(2);
	expect(teams!.y).toBeGreaterThanOrEqual(matches!.y + matches!.height);
	const upcoming = await page
		.getByRole('region', { name: 'Upcoming matches' })
		.boundingBox();
	expect(upcoming).toBeTruthy();
	expect(Math.abs(upcoming!.x - matches!.x)).toBeLessThan(2);
	expect(upcoming!.x + upcoming!.width).toBeLessThan(teams!.x);
	expect(Math.abs(upcoming!.y - teams!.y)).toBeLessThan(20);
	await rail.getByRole('button', { name: 'Match schedule' }).click();
	await expect(page).toHaveURL(/matches/);
	await expect(page.locator('.design-viewport.wide-frame')).toBeVisible();
	await expect(
		rail.getByRole('button', { name: 'Match schedule' }),
	).toHaveAttribute('aria-current', 'page');

	await rail.getByRole('button', { name: 'Home', exact: true }).click();
	await page.setViewportSize({ width: 393, height: 852 });
	await expect(rail).toHaveCount(0);
	await expect(
		page.getByRole('navigation', { name: 'Dashboard navigation', exact: true }),
	).toBeVisible();
});

const wideRoutes = [
	'/dashboard/home',
	'/dashboard/scouting/matches',
	'/dashboard/scouting/rankings',
	'/dashboard/alliances',
	'/dashboard/scouting',
	'/dashboard/scouting/scouters',
	'/dashboard/scouting/scouters/archived',
	'/dashboard/scouting/responses',
	'/dashboard/scouting/shifts',
	'/dashboard/team-lookup?team=8033',
	'/dashboard/forms',
	'/dashboard/picklists',
	'/dashboard/strategy',
	'/dashboard/strategy/predictor',
	'/dashboard/strategy/plans',
	'/dashboard/strategy/rank-sim',
	'/dashboard/strategy/comparison',
	'/dashboard/strategy/sandbox',
	'/dashboard/strategy/history',
	'/dashboard/scouting/validation',
	'/dashboard/settings',
	'/dashboard/settings/tournament',
	'/dashboard/api-keys',
];

for (const width of [1050, 1440, 1920]) {
	test(`primary desktop pages use the wide canvas at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 860 });
		for (const path of wideRoutes) {
			await page.goto(path);
			const viewport = page.locator('.design-viewport.wide-frame');
			await expect(viewport, path).toBeVisible();
			const [frame, rail] = await Promise.all([
				viewport.locator('.design-frame').boundingBox(),
				page
					.getByRole('complementary', { name: 'Dashboard sidebar' })
					.boundingBox(),
			]);
			expect(frame?.width, path).toBeGreaterThan(width * 0.65);
			expect(Math.abs(frame!.x - (rail!.x + rail!.width)), path).toBeLessThan(
				2,
			);
			expect(Math.abs(frame!.x + frame!.width - width), path).toBeLessThan(2);
			expect(Math.abs(frame!.width - (width - rail!.width)), path).toBeLessThan(
				2,
			);
			expect(frame!.height, path).toBeGreaterThanOrEqual(858);
		}
	});
}

test('desktop dropdowns open independently and account opens settings', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 820 });
	await page.goto('/dashboard/forms');
	const rail = page.getByRole('navigation', {
		name: 'Desktop Dashboard navigation',
	});
	const forms = rail.getByRole('button', { name: 'Forms pages' });
	await expect(forms).toHaveAttribute('aria-expanded', 'true');
	await forms.click();
	await expect(rail.getByRole('button', { name: 'Form library' })).toBeHidden();
	await rail.getByRole('button', { name: 'Home pages' }).click();
	await rail.getByRole('button', { name: 'Alliances' }).click();
	await expect(page).toHaveURL(/\/dashboard\/alliances/);
	await expect(rail.getByRole('button', { name: 'Alliances' })).toHaveAttribute(
		'aria-current',
		'page',
	);
	await page.getByRole('button', { name: 'Account settings' }).click();
	await expect(page).toHaveURL(/\/dashboard\/settings/);
});

test('a narrow Match Schedule still has the phone frame', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/dashboard/scouting/matches');
	await expect(page.locator('.design-frame')).toBeVisible();
	await expect(page.locator('.design-viewport.wide-frame')).toHaveCount(0);
	const frame = await page.locator('.design-frame').boundingBox();
	expect(frame?.width).toBeLessThanOrEqual(393);
});
