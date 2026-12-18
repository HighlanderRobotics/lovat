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
	await expect(hero.getByText('Week 2', { exact: true })).toBeVisible();
	await expect(hero.locator('.event-photo')).toHaveAttribute(
		'src',
		'/design-assets/desktop-event/san-francisco.jpg',
	);
	await expect
		.poll(() =>
			hero
				.locator('.event-photo')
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
	const blueRps = last.locator('.alliance.blue .bonuses img');
	const redRps = last.locator('.alliance.red .bonuses img');
	await expect(blueRps).toHaveCount(3);
	await expect(redRps).toHaveCount(3);
	const markers = await last.locator('.bonuses img').evaluateAll((images) =>
		images.map((img) => {
			const rect = img.getBoundingClientRect();
			return { y: rect.y, width: rect.width, height: rect.height };
		}),
	);
	expect(
		markers.every(({ width, height }) => width === 9 && height === 9),
	).toBe(true);
	expect(markers[1].y - markers[0].y).toBe(11);
	expect(markers[4].y - markers[3].y).toBe(11);
	await expect
		.poll(() =>
			last
				.locator('.bonuses img')
				.evaluateAll((images) =>
					images.every((img) => (img as HTMLImageElement).naturalWidth === 9),
				),
		)
		.toBe(true);
	const teamCard = page.getByRole('button', {
		name: /1323 · MadTown Robotics/,
	});
	await expect(teamCard.locator('img')).toBeVisible();
	await expect
		.poll(() =>
			teamCard
				.locator('img')
				.evaluate((img: HTMLImageElement) => img.naturalWidth),
		)
		.toBeGreaterThan(0);
	const current = page.locator('[data-match-slot="current"]');
	await expect(last.locator('[data-desktop-match-row]')).toBeVisible();
	await expect(last.getByText('FINAL', { exact: true })).toBeVisible();
	await expect(current.getByText('LIVE', { exact: true })).toBeVisible();
	await expect(
		page.locator('[data-match-slot="followed"]').getByText('NEXT FOR 8033'),
	).toBeVisible();
	await expect(hero.locator('img[alt="Highlander Robotics logo"]')).toHaveCount(
		0,
	);
	const upcoming = page.getByRole('region', { name: 'Upcoming matches' });
	await expect(
		upcoming.getByRole('button', { name: /Qualification 57.*Blue/ }),
	).toBeVisible();
	const upcomingRows = upcoming.getByRole('button');
	await expect(upcomingRows).toHaveCount(3);
	await expect(upcomingRows.filter({ hasText: /(?:Red|Blue)/ })).toHaveCount(3);

	const standing = page.getByRole('region', { name: 'Team 8033 standing' });
	await expect(
		standing.getByText('Projected rank', { exact: true }),
	).toBeVisible();
	await expect(standing.getByText('4th', { exact: true })).toBeVisible();
	await expect(standing.getByText('5th', { exact: true })).toBeVisible();
	await expect(current.getByText('Predicted', { exact: true })).toHaveCount(2);
	await expect(current.getByText('246', { exact: true })).toBeVisible();
	await expect(current.getByText('284', { exact: true })).toBeVisible();

	await expect(
		current.getByRole('img', { name: 'Energized: projected to earn' }),
	).toHaveCount(2);
	await expect(
		current.getByRole('img', { name: 'Supercharged: not projected to earn' }),
	).toHaveCount(2);
	await expect(
		current.getByRole('img', { name: 'Traversal: not modeled' }),
	).toHaveCount(2);
	await expect(teamCard.locator('.logo')).toHaveCSS(
		'background-color',
		'rgb(56, 54, 56)',
	);
	await expect(teamCard.locator('.logo')).toHaveCSS('width', '36px');
	await expect(teamCard.locator('.leader-identity')).toHaveCSS('gap', '12px');
	await expect(teamCard.locator('img')).toHaveCSS('width', '24px');
	await expect(
		page.getByRole('button', { name: /5940 · BREAD/ }).locator('.logo'),
	).toHaveCSS('background-color', 'rgb(255, 224, 187)');

	const breadCard = page.getByRole('button', { name: /5940 · BREAD/ });
	await expect(breadCard).toHaveCSS(
		'background-image',
		/linear-gradient\(90deg, rgba\(255, 224, 187, 0\.25\),/,
	);
	await expect(teamCard).toHaveCSS('background-image', 'none');

	await expect(last.locator('.prediction-label')).toHaveCount(0);
	await expect(last.getByText('Predicted', { exact: true })).toHaveCount(0);
	for (const kind of ['next', 'followed'])
		await expect(
			page
				.locator(`[data-match-slot="${kind}"]`)
				.getByText('Predicted', { exact: true }),
		).toHaveCount(2);
	const logo = standing.getByRole('img', { name: 'Highlander Robotics logo' });
	await expect(logo).toBeVisible();
	await expect(logo).toHaveCSS('width', '28px');
	await expect
		.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth))
		.toBeGreaterThan(0);
	const progress = standing.getByRole('progressbar', {
		name: 'Qualification progress',
	});
	await expect(progress).toBeVisible();
	await expect(progress).toHaveCSS('accent-color', 'rgb(181, 154, 255)');
	await expect(standing.locator('.progress-count')).toHaveText(/^\d+\/\d+$/);
	await expect(
		page.getByRole('progressbar', { name: 'Qualification progress' }),
	).toHaveCount(1);
	for (const width of [1440, 1050]) {
		await page.setViewportSize({ width, height: 970 });
		const [blue, red, chevron, row, banner] = await Promise.all([
			last.locator('.alliance.blue').boundingBox(),
			last.locator('.alliance.red').boundingBox(),
			last.getByRole('button', { name: /^Open / }).boundingBox(),
			last.locator('[data-desktop-match-row]').boundingBox(),
			hero.boundingBox(),
		]);
		expect(row!.width).toBeCloseTo(banner!.width, 0);
		expect(blue!.x + blue!.width).toBeLessThan(red!.x);
		expect(Math.abs(blue!.width - red!.width)).toBeLessThan(1);
		expect(chevron!.x).toBeGreaterThan(red!.x + red!.width);
	}

	const styles = await page
		.locator('[data-match-slot] .badge')
		.evaluateAll((badges) =>
			badges.map((badge) => {
				const style = getComputedStyle(badge);
				return { color: style.color, background: style.backgroundColor };
			}),
		);
	expect(styles[2]).toEqual(styles[0]);
	expect(styles[3]).toEqual(styles[0]);
	const [r, g, b] = styles[1].background.match(/\d+/g)!.map(Number);
	expect(r).toBeGreaterThan(Math.max(g, b));
	expect(styles[1].color).toBe('rgb(255, 255, 255)');
	const rowColors = await page
		.locator('[data-match-slot] [data-desktop-match-row]')
		.evaluateAll((rows) =>
			rows.map((row) => getComputedStyle(row).backgroundColor),
		);
	expect(rowColors[2]).toBe(rowColors[0]);
	expect(rowColors[3]).toBe(rowColors[0]);
	expect(rowColors[1]).toBe(rowColors[0]);
	const winner = last
		.locator('.alliance')
		.filter({ has: page.locator('.winning-score') });
	await expect(winner.locator('.score strong')).toHaveCSS('font-size', '20px');
	await expect(winner.locator('.team-slot strong').first()).toHaveCSS(
		'font-size',
		'16px',
	);
	await expect(winner.locator('.score strong')).toHaveCSS(
		'text-decoration-line',
		'underline',
	);
	await expect(winner.locator('.team-slot button span').first()).toHaveCSS(
		'font-size',
		'11px',
	);
	for (const side of ['blue', 'red']) {
		const neutral = await current
			.locator(`.alliance.${side}`)
			.evaluate((alliance) => getComputedStyle(alliance).backgroundColor);
		await expect(last.locator(`.alliance.${side}`)).toHaveCSS(
			'background-color',
			neutral,
		);
	}
	const nextStatus = page.locator('[data-match-slot="followed"] .secondary');
	await expect(nextStatus.locator('small')).toBeVisible();
	const [tag, time] = await Promise.all([
		nextStatus.locator('.badge').boundingBox(),
		nextStatus.locator('small').boundingBox(),
	]);
	expect(time!.x).toBeGreaterThan(tag!.x + tag!.width);
	expect(time!.y + time!.height / 2).toBeCloseTo(tag!.y + tag!.height / 2, 0);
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
