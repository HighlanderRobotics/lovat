import { expect, test } from '@playwright/test';

test('desktop Home uses the approved photo, real schedule slots, and match search', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 970 });
	await page.goto('/dashboard/home');
	await expect(
		page.getByRole('heading', { name: 'Home', exact: true }),
	).toBeVisible();
	const hero = page.getByRole('button', {
		name: /CA District San Francisco Event/,
	});
	await expect(hero.locator('img')).toHaveAttribute(
		'src',
		'/design-assets/desktop-event/san-francisco.jpg',
	);
	await expect
		.poll(() =>
			hero
				.locator('img')
				.evaluate((image: HTMLImageElement) => image.naturalWidth),
		)
		.toBeGreaterThan(0);
	await expect(page.locator('[data-match-slot]')).toHaveCount(4);
	await expect(
		page
			.locator('[data-match-slot]')
			.evaluateAll((cards) =>
				cards.map((card) => card.getAttribute('data-match-slot')),
			),
	).resolves.toEqual(['last', 'current', 'next', 'followed']);
	const last = page.locator('[data-match-slot="last"]');
	const current = page.locator('[data-match-slot="current"]');
	const [lastBox, currentBox] = await Promise.all([
		last.boundingBox(),
		current.boundingBox(),
	]);
	expect(lastBox?.height).toBeCloseTo(currentBox!.height, 0);
	await page.getByRole('button', { name: 'Search teams or matches' }).click();
	await page
		.getByRole('combobox', { name: 'Search teams or matches' })
		.fill('Q54');
	await expect(
		page.getByRole('option', { name: 'Qualification 54' }),
	).toBeVisible();
});

test('desktop rankings retain team and metric controls beside the account team standing', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 860 });
	await page.goto('/dashboard/scouting/rankings');
	const list = page.getByRole('region', { name: 'Qualification rankings' });
	const team = page.getByRole('region', { name: 'Team 8033 standing' });
	await expect(list).toBeVisible();
	await expect(team).toBeVisible();
	const [listBox, teamBox] = await Promise.all([
		list.boundingBox(),
		team.boundingBox(),
	]);
	expect(teamBox!.x).toBeGreaterThan(listBox!.x + listBox!.width);
	await page.getByRole('tab', { name: 'Win / loss / tie' }).click();
	await expect(page).toHaveURL(/rankings\/record/);
	await expect(
		page.getByRole('tab', { name: 'Win / loss / tie' }),
	).toHaveAttribute('aria-selected', 'true');
});

test('desktop alliances and reports display real status and empty timeline', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 860 });
	await page.goto('/dashboard/alliances');
	await expect(
		page.getByRole('heading', { name: /^Alliance selection at / }),
	).toBeVisible();
	await page.getByRole('tab', { name: 'Bracket' }).click();
	await expect(page).toHaveURL(/alliances\/bracket/);
	await page.goto(
		'/dashboard/raw-report?report=demo&team=8033&match=2026casnf_qm55',
	);
	await expect(
		page.getByRole('complementary', { name: 'Report details' }),
	).toBeVisible();
	await page.getByRole('tab', { name: 'Timeline' }).click();
	await expect(
		page.getByRole('heading', { name: 'No timeline available' }),
	).toBeVisible();
	await expect(
		page.getByRole('complementary', { name: 'Report details' }),
	).toContainText('Q55');
});
