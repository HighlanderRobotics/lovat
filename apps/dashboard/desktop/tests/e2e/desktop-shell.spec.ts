import { expect, test } from '@playwright/test';

test('desktop Home uses a left rail and separates matches from teams', async ({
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
	const [nav, matches, teams] = await Promise.all([
		page
			.getByRole('complementary', { name: 'Dashboard sidebar' })
			.boundingBox(),
		page.getByRole('heading', { name: 'Matches', exact: true }).boundingBox(),
		page.getByRole('heading', { name: 'Teams', exact: true }).boundingBox(),
	]);
	expect(nav && matches && teams).toBeTruthy();
	expect(nav!.x).toBeLessThan(3);
	expect(matches!.x).toBeGreaterThan(nav!.x + nav!.width);
	expect(teams!.x - matches!.x).toBeGreaterThan(300);
	expect(Math.abs(matches!.y - teams!.y)).toBeLessThan(4);
	await rail.getByLabel('Scouting pages').click();
	await rail.getByRole('button', { name: 'Match schedule' }).click();
	await expect(page).toHaveURL(/matches/);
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
