import { test, expect, type Page } from '@playwright/test';

async function chooseSource(page: Page, name: RegExp) {
	await page.getByRole('combobox', { name: /^Data source/ }).click();
	await page.getByRole('option', { name }).click();
}

test('Home search suggests the same Teams rows without leaving Home', async ({
	page,
}) => {
	await page.setViewportSize({ width: 393, height: 550 });
	await page.goto('/dashboard/scouting/rankings');
	const team = page.getByRole('button', { name: /8033 - Highlander Robotics/ });
	const rowText = await team.innerText();
	await page.goto('/dashboard/home');
	const hero = page.getByText('CA District San Francisco Event', {
		exact: true,
	});
	await page.getByRole('button', { name: 'search', exact: true }).click();
	const search = page.getByRole('combobox', { name: 'Search teams' });
	await expect(search).toBeFocused();
	await expect(search).toHaveValue('');
	await search.fill('803');
	await expect(page).toHaveURL(/\/dashboard\/home$/);
	await expect(hero).toBeVisible();
	await expect(page.getByRole('option')).toHaveCount(1);
	const result = page.getByRole('option', {
		name: /8033 - Highlander Robotics/,
	});
	await expect(result).toHaveText(rowText, { useInnerText: true });
	await search.fill('bread');
	await expect(
		page.getByRole('option', { name: /5940 - BREAD/ }),
	).toBeVisible();
	await search.fill('no such team');
	await expect(page.getByRole('status')).toHaveText('No matching teams');
	await search.press('Escape');
	await expect(page).toHaveURL(/\/dashboard\/home$/);
	await expect(search).toHaveCount(0);
	await page.getByRole('button', { name: 'search', exact: true }).click();
	await search.fill('highlander');
	await search.press('ArrowDown');
	await expect(result).toHaveAttribute('aria-selected', 'true');
	await search.press('Enter');
	await expect(
		page.getByRole('heading', { name: 'Team Lookup' }),
	).toBeVisible();
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(page).toHaveURL(/\/dashboard\/home$/);
	await expect(search).toHaveCount(0);
	await page.getByRole('button', { name: 'search', exact: true }).click();
	await search.fill('eaglestrike');
	await page.getByRole('option', { name: /114.*Eaglestrike/ }).click();
	await expect(
		page.getByRole('heading', { name: 'Team Lookup' }),
	).toBeVisible();
	await expect(page.getByText('Eaglestrike', { exact: true })).toBeVisible();
});

test('team lookup keeps scope and form selection while opening scouting reports', async ({
	page,
}) => {
	await page.goto('/dashboard/team-lookup?source=regional');
	const live = page.locator('.design-frame > .design-page');
	const source = page.getByRole('combobox', { name: /^Data source/ });
	await expect(
		page.getByRole('heading', { name: 'Team Lookup' }),
	).toBeVisible();
	await expect(
		live.getByRole('img', { name: 'Team 8033 robot' }),
	).toBeVisible();
	await expect
		.poll(() =>
			live
				.getByRole('img', { name: 'Team 8033 robot' })
				.evaluate((element) => (element as HTMLImageElement).naturalWidth),
		)
		.toBeGreaterThan(0);
	await page.getByRole('link', { name: /Recovery time.*Rank 1 of 4/ }).click();
	await expect(
		page.getByRole('heading', { name: 'Recovery - 8033', exact: true }),
	).toBeVisible();
	await expect(
		live.locator('.summary [aria-label="Rank 1 of 4"]'),
	).toBeVisible();
	await expect(live.getByRole('link', { name: /Qualification 3/ })).toHaveCount(
		0,
	);
	await live
		.locator('.chart')
		.getByRole('link', { name: /Qualification 1/ })
		.click();
	await expect(live.getByText('Scouted by Jack S')).toBeVisible();
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await chooseSource(page, /DCMP Pit Scouting/);
	await expect(
		live.getByRole('progressbar', { name: 'Driving' }),
	).toHaveAttribute('aria-valuenow', '100');
	await expect(
		live.getByRole('progressbar', { name: 'Cycle speed' }),
	).toHaveAttribute('aria-valuenow', '50');
	await expect(
		live.getByRole('group', { name: 'Photo of their electrical' }),
	).toBeVisible();
	await expect(live.getByRole('button', { name: 'Next photo' })).toHaveCount(0);
	await page.getByRole('link', { name: /Which strengths stood out/ }).click();
	await expect(page).toHaveURL(/team-lookup\/breakdown\?/);
	const breakdown = live.getByRole('group', { name: 'Breakdown segments' });
	await breakdown
		.getByRole('button', { name: 'Cycle speed', exact: true })
		.click();
	await expect(
		live.getByRole('button', { name: /Qualification 3/ }),
	).toHaveCount(0);
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(source).toContainText('DCMP Pit Scouting');
	await source.click();
	await expect(page.getByRole('option')).toHaveCount(2);
	await expect(
		page.getByRole('option', { name: /DCMP Pit Scouting/ }),
	).toBeVisible();
	await page.getByRole('option', { name: /Lovat Match Scouting/ }).click();
	await page.getByRole('button', { name: 'Breakdowns' }).click();
	await expect(
		page.getByRole('link', { name: /Match consistency/ }),
	).toHaveCount(0);
	await page.getByRole('link', { name: /^Roles$/ }).click();
	await expect(
		page.getByRole('heading', { name: 'Roles - 8033', exact: true }),
	).toBeVisible();
	await page.getByRole('link', { name: /Qualification 1/ }).click();
	await expect(live.getByText('Scouted by Jack S')).toBeVisible();
});

test('favorite teams appear in Home search after reloading', async ({
	page,
}) => {
	await page.goto('/dashboard/team-lookup?source=regional');
	const favorite = page.getByRole('button', { name: 'Favorite team' });
	await expect(favorite).toHaveAttribute('aria-pressed', 'false');
	await favorite.click();
	await expect(favorite).toHaveAttribute('aria-pressed', 'true');
	await page.goto('/dashboard/home');
	await page.getByRole('button', { name: 'search', exact: true }).click();
	await expect(
		page.getByRole('listbox', { name: 'Favorite teams' }).getByRole('option', {
			name: /8033.*Highlander Robotics/,
		}),
	).toBeVisible();
	await page.getByRole('option', { name: /8033.*Highlander Robotics/ }).click();
	await expect(favorite).toHaveAttribute('aria-pressed', 'true');
	await favorite.click();
	await page.goto('/dashboard/home');
	await page.getByRole('button', { name: 'search', exact: true }).click();
	await expect(
		page.getByRole('listbox', { name: 'Favorite teams' }),
	).toHaveCount(0);
});

test('team lookup restores the overview scroll after a detail visit', async ({
	page,
}) => {
	await page.setViewportSize({ width: 393, height: 470 });
	await page.goto('/dashboard/team-lookup?source=regional');
	await chooseSource(page, /DCMP Pit Scouting/);
	const body = page.locator('.design-frame > .design-page .lookup-body');
	const question = page.getByRole('link', {
		name: /Which strengths stood out/,
	});
	await question.scrollIntoViewIfNeeded();
	await expect
		.poll(() => body.evaluate((element) => element.scrollTop))
		.toBeGreaterThan(0);
	const scroll = await body.evaluate((element) => element.scrollTop);
	await question.click();
	await expect(
		page.getByRole('heading', {
			name: 'Which strengths stood out? - 8033',
			exact: true,
		}),
	).toBeVisible();
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(
		page.getByRole('heading', { name: 'Team Lookup' }),
	).toBeVisible();
	await expect
		.poll(() => body.evaluate((element) => element.scrollTop))
		.toBe(scroll);
});

test('team identity and tabs stay pinned after the photo scrolls away', async ({
	page,
}) => {
	await page.setViewportSize({ width: 393, height: 550 });
	await page.goto('/dashboard/team-lookup?source=regional');
	const tile = page.getByRole('link', { name: /^Total, / });
	await tile.evaluate((element) =>
		element.setAttribute('data-test-mount', 'original'),
	);
	const body = page.locator('.design-frame > .design-page .lookup-body');
	await body.evaluate((element) => {
		element.scrollTop = element.scrollHeight;
	});
	const tabs = page.locator('.overview-tabs');
	const identity = page.locator('.team-header');
	const photo = page.locator('.robot-photo');
	const pinned = (await identity.boundingBox())!;
	const bodyBox = (await body.boundingBox())!;
	const photoBox = (await photo.boundingBox())!;
	expect(pinned.y).toBeCloseTo(bodyBox.y, 0);
	expect(photoBox.y + photoBox.height).toBeLessThanOrEqual(bodyBox.y);
	await expect(tabs).toHaveClass(/pinned/);
	await expect
		.poll(() =>
			tabs.evaluate(
				(element) => getComputedStyle(element, '::after').borderBottomWidth,
			),
		)
		.toBe('1px');
	const y = (await tabs.boundingBox())!.y;
	expect(y).toBeCloseTo(pinned.y + pinned.height, 0);
	const url = page.url();
	for (const name of ['Breakdowns', 'Notes', 'Metrics']) {
		await tabs.getByRole('button', { name, exact: true }).click();
		await expect
			.poll(async () => Math.abs((await tabs.boundingBox())!.y - y))
			.toBeLessThan(1);
		await expect
			.poll(async () => Math.abs((await identity.boundingBox())!.y - pinned.y))
			.toBeLessThan(1);
	}
	await expect(tile).toHaveAttribute('data-test-mount', 'original');
	await expect(page).toHaveURL(url);
});

test('Lovat notes show the event list and short-answer cards page in place', async ({
	page,
}) => {
	await page.goto('/dashboard/team-lookup?source=regional');
	await page.getByRole('button', { name: 'Notes', exact: true }).click();
	const event = page.getByRole('region', {
		name: 'San Francisco District Event',
	});
	await expect(
		event.getByRole('link', { name: /Kept cycles steady through traffic/ }),
	).toBeVisible();
	await expect(
		page.getByRole('region', { name: 'Glendale District Event' }),
	).toBeVisible();
	await expect(page.getByRole('button', { name: 'Next note' })).toHaveCount(0);
	await event.getByRole('button', { name: 'Edit note' }).click();
	await event
		.getByRole('textbox', { name: 'Edit note' })
		.fill('Updated scouting note.');
	await event.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(
		event.getByRole('link', { name: /Updated scouting note/ }),
	).toBeVisible();
	await chooseSource(page, /DCMP Pit Scouting/);
	const note = page.getByRole('group', { name: 'Notes', exact: true });
	const url = page.url();
	await expect(note).toContainText('Maintained a steady pace.');
	await note.getByRole('button', { name: 'Next note' }).click();
	await expect(note).toContainText('Recovered quickly after contact.');
	await note.getByRole('button', { name: 'Previous note' }).click();
	await expect(note).toContainText('Maintained a steady pace.');
	await expect(page).toHaveURL(url);
});

test('the two form choices use the selected event scope', async ({ page }) => {
	await page.goto('/dashboard/team-lookup?team=8033&source=practice');
	await expect(page.getByRole('img', { name: 'Team 8033 robot' })).toHaveCount(
		0,
	);
	await chooseSource(page, /DCMP Pit Scouting.*1 report/);
	await expect(page.getByText('Driving', { exact: true })).toBeVisible();
	await expect(page.getByRole('progressbar')).toHaveCount(0);
	await page.goto('/dashboard/team-lookup?team=8033&source=archive');
	await expect(
		page.getByRole('link', { name: /Completed cycles/ }),
	).toBeVisible();
	await expect(page.getByRole('link', { name: /Recovery time/ })).toHaveCount(
		0,
	);
});

test('metric tabs change in place and Back returns to the last selected metric', async ({
	page,
}) => {
	await page.goto('/dashboard/team-lookup?source=regional');
	await page.getByRole('link', { name: /^Total, / }).click();
	const chart = page.locator('.design-frame > .design-page .chart');
	await chart.evaluate((element) =>
		element.setAttribute('data-test-mount', 'original'),
	);
	await page.getByRole('button', { name: 'Auto', exact: true }).click();
	await expect(page).toHaveURL(/item=autoPoints$/);
	await expect(
		page.getByRole('button', { name: 'Auto', exact: true }),
	).toHaveAttribute('aria-pressed', 'true');
	await expect(chart).toHaveAttribute('data-test-mount', 'original');
	await chart.getByRole('link', { name: /Qualification 1/ }).click();
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(
		page.getByRole('button', { name: 'Auto', exact: true }),
	).toHaveAttribute('aria-pressed', 'true');
});

test('all San Francisco teams are searchable and lookup shows published match data', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/rankings');
	await expect(page.locator('.rankings-body .team-row')).toHaveCount(38);
	await expect(
		page.getByRole('button', {
			name: /1323 - MadTown Robotics.*58 RP.*12 QM.*1/,
		}),
	).toBeVisible();
	await page
		.getByRole('button', { name: /8033 - Highlander Robotics/ })
		.click();
	await expect(page.locator('.team-standing')).toHaveText(/#5\s*8-4-0/);
	await expect(
		page.getByRole('img', { name: 'Team 8033 robot' }),
	).toHaveAttribute('src', '/robot-photos/2026-8033.jpg');
	await expect(
		page.getByRole('combobox', { name: /Data source/ }),
	).toContainText('12 matches');
	await page
		.getByRole('link', { name: /Alliance score, 170.1 pts, Rank .* of 38/ })
		.click();
	await page
		.locator('.chart')
		.getByRole('link', { name: /^Qualification 3, 107.0 pts$/ })
		.click();
	await expect(
		page.getByText('CA District San Francisco Event · Blue alliance'),
	).toBeVisible();
	await expect(page.getByText('Alliance score · 107.0 pts')).toBeVisible();
	await expect(page.getByText('Opponent score · 211.0 pts')).toBeVisible();
	await expect(
		page.getByRole('link', { name: 'View on The Blue Alliance' }),
	).toHaveAttribute(
		'href',
		'https://www.thebluealliance.com/match/2026casnf_qm3',
	);
	await page.goto('/dashboard/home');
	await page.getByRole('button', { name: 'search', exact: true }).click();
	await page
		.getByRole('combobox', { name: 'Search teams' })
		.fill('Drew Robotics');
	await page.getByRole('option', { name: /8852 - Drew Robotics/ }).click();
	await expect(page.getByText('Drew Robotics', { exact: true })).toBeVisible();
	await expect(page.getByRole('img', { name: 'Team 8852 robot' })).toHaveCount(
		0,
	);
	await page.goto('/dashboard/team-lookup?team=7426');
	await expect(
		page.getByRole('combobox', { name: /Data source/ }),
	).toContainText('Las Vegas Regional');
	await expect(
		page.getByRole('img', { name: 'Team 7426 robot' }),
	).toBeVisible();
});

test('desktop lookup defaults to compact overview with accessible score history and consistent selectors', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/dashboard/team-lookup?team=8033&source=2026casnf');
	const tabs = page.getByRole('group', { name: 'Team Lookup sections' });
	await expect(
		tabs.getByRole('button', { name: 'Overview', exact: true }),
	).toHaveAttribute('aria-pressed', 'true');
	await expect(tabs).toHaveClass(/mg-tab-list/);
	const chart = page.getByRole('slider', {
		name: 'Qualification scores by match',
	});
	await expect(chart).toHaveAttribute('aria-valuemax', '12');
	const distribution = page.getByRole('region', { name: 'Score distribution' });
	await expect(
		distribution.getByRole('img', { name: /Alliance: minimum/ }),
	).toBeVisible();
	await expect(distribution.getByRole('table')).toHaveCount(0);
	await distribution.getByRole('button', { name: 'Statistics' }).click();
	await expect(
		distribution.getByRole('row', { name: /Alliance 12 170.1/ }),
	).toBeVisible();
	const results = page.getByRole('region', {
		name: 'Recent qualification results',
	});
	await expect(results.locator('tbody tr')).toHaveCount(4);
	await expect(results.locator('tbody tr').first()).toContainText('Q75');
	await expect(results.locator('tbody tr').first()).toContainText('185');
	const height = (await chart.boundingBox())!.height;
	await page.setViewportSize({ width: 1920, height: 1080 });
	await expect
		.poll(async () => Math.abs((await chart.boundingBox())!.height - height))
		.toBeLessThan(3);
	await page.setViewportSize({ width: 1440, height: 900 });

	await chart.press('Home');
	await expect(chart).toHaveAttribute(
		'aria-valuetext',
		/Qualification 3, Alliance: 107, Opponent: 211/,
	);
	await expect(
		page.getByRole('img', { name: 'Team 8033 robot' }),
	).toBeVisible();
	await expect(page.getByRole('combobox', { name: 'Data source' })).toHaveCount(
		0,
	);
	await expect(page.getByRole('combobox', { name: 'Tournament' })).toHaveCount(
		0,
	);
	await expect(
		page.getByRole('button', { name: /Change tournament/ }),
	).toHaveCount(0);
	await expect(
		page
			.locator('.workspace-header .event')
			.getByText('CA District San Francisco Event', { exact: true }),
	).toBeVisible();
	await tabs.getByRole('button', { name: 'Metrics', exact: true }).click();
	const table = page.getByRole('region', { name: 'Team metrics', exact: true });
	await expect(table).toBeVisible();

	const header = page.locator('.workspace-header');
	const firstHeading = table.locator('.group-heading').first();
	await expect(firstHeading).toBeVisible();
	await expect
		.poll(async () => {
			const top = (await firstHeading.boundingBox())!.y;
			const box = (await header.boundingBox())!;
			return top - box.y - box.height;
		})
		.toBeGreaterThanOrEqual(16);
	await expect(table.getByRole('button', { name: 'Show details' })).toHaveCount(
		0,
	);
	await expect(table.getByRole('img', { name: /12 observations/ })).toHaveCount(
		3,
	);
	// Every card reserves a trend, including unobserved private scouting metrics.
	const cards = table.locator('.metric');
	await expect(table.locator('.metric .value-line [role="img"]')).toHaveCount(
		await cards.count(),
	);
	await expect(
		table.getByRole('img', { name: /no observations/ }).first(),
	).toBeVisible();

	await expect(
		table.getByRole('searchbox', { name: 'Search metrics' }),
	).toHaveCount(0);
	await expect(
		table.getByRole('heading', { name: 'Team metrics', exact: true }),
	).toHaveCount(0);
	await expect(
		table.getByRole('link', { name: /Opponent score/ }),
	).toBeVisible();
	await expect(
		table.getByRole('link', { name: /Alliance score/ }),
	).toBeVisible();

	await expect(page.getByRole('img', { name: 'Team 8033 robot' })).toHaveCount(
		0,
	);
	await expect(
		page.getByRole('link', { name: /Alliance score, 170.1 pts/ }),
	).toBeVisible();
	await tabs.getByRole('button', { name: 'Breakdowns', exact: true }).click();
	const breakdowns = page.getByRole('region', { name: 'Team breakdowns' });
	await expect(breakdowns.getByText('Win', { exact: true })).toBeVisible();
	await expect(breakdowns.getByText('Roles', { exact: true })).toBeVisible();
	await expect(
		breakdowns.getByText('Auto Climb', { exact: true }),
	).toBeVisible();
	await expect(
		breakdowns.getByText('Match margin', { exact: true }),
	).toHaveCount(0);
	await breakdowns
		.getByRole('searchbox', { name: 'Search breakdowns' })
		.fill('nonexistent');
	await expect(breakdowns.getByText('No breakdowns available.')).toBeVisible();
	await tabs.getByRole('button', { name: 'Notes', exact: true }).click();
	await expect(
		page.getByRole('searchbox', { name: 'Search notes' }),
	).toBeVisible();
	await tabs.getByRole('button', { name: 'Matches', exact: true }).click();
	await expect(
		page.getByLabel('Team match schedule', { exact: true }),
	).toBeVisible();
	const filter = page.getByRole('group', { name: 'Team match filter' });
	await filter.getByRole('button', { name: 'Completed', exact: true }).click();
	await expect(
		filter.getByRole('button', { name: 'Completed', exact: true }),
	).toHaveAttribute('aria-pressed', 'true');
	await page
		.getByRole('searchbox', { name: 'Search team matches' })
		.fill('not-a-match');
	await expect(page.getByText('No matching matches')).toBeVisible();
	await page.goto('/dashboard/team-lookup?team=7426&source=2026nvlv');
	await expect(
		tabs.getByRole('button', { name: 'Overview', exact: true }),
	).toHaveAttribute('aria-pressed', 'true');
	await tabs.getByRole('button', { name: 'Matches', exact: true }).click();
	const historic = page.getByLabel('Historical team match results');
	await expect(historic).toContainText('Las Vegas Regional');
	await expect(historic.locator('[data-match-result]')).toHaveCount(10);
	await expect(
		historic.getByLabel('Blue alliance', { exact: true }),
	).toHaveCount(10);
	await expect(
		historic.getByLabel('Red alliance', { exact: true }),
	).toHaveCount(10);
	await historic
		.getByRole('searchbox', { name: 'Search historical matches' })
		.fill('not-a-match');
	await expect(historic.getByText('No matching matches.')).toBeVisible();
	await historic
		.getByRole('searchbox', { name: 'Search historical matches' })
		.clear();

	await expect(historic.getByRole('link').first()).toHaveAttribute(
		'href',
		/2026nvlv_qm/,
	);
});

test('desktop form tabs keep one scoped view for each form without dropdowns', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/dashboard/team-lookup?team=8033&source=regional');
	const tabs = page.getByRole('group', { name: 'Team Lookup sections' });
	const form = tabs.getByRole('button', {
		name: 'DCMP Pit Scouting',
		exact: true,
	});
	await expect(form).toBeVisible();
	await form.click();
	await expect(form).toHaveAttribute('aria-pressed', 'true');
	await expect(
		page.getByRole('region', { name: 'DCMP Pit Scouting', exact: true }),
	).toBeVisible();
	await expect(
		page.getByText('Rate their electrical reliability', { exact: true }),
	).toBeVisible();
	await expect(page.getByRole('combobox', { name: 'Data source' })).toHaveCount(
		0,
	);
	await expect(
		page.getByRole('button', { name: /Change tournament/ }),
	).toHaveCount(0);
	await tabs.getByRole('button', { name: 'Metrics', exact: true }).click();
	const metrics = page.getByRole('region', {
		name: 'Team metrics',
		exact: true,
	});
	await expect(metrics).toBeVisible();
	await expect(form).toHaveAttribute('aria-pressed', 'false');
	await expect(metrics.locator('.cards > .metric').first()).toBeVisible();
	await expect(metrics.getByText('L1 Time', { exact: true })).toBeVisible();
	await expect(
		metrics
			.getByRole('region', { name: 'Overview', exact: true })
			.getByText('Driver Ability', { exact: true }),
	).toBeVisible();
	await expect(
		metrics
			.getByRole('region', { name: 'Scoring', exact: true })
			.getByText('Endgame', { exact: true }),
	).toBeVisible();
	await expect(
		metrics
			.getByRole('region', { name: 'Hub', exact: true })
			.getByText('Total Fuel Throughput', { exact: true }),
	).toBeVisible();

	await expect(
		metrics.getByText('Total Fuel Fed', { exact: true }),
	).toBeVisible();
	await tabs.getByRole('button', { name: 'Breakdowns', exact: true }).click();
	await expect(
		page
			.getByRole('region', { name: 'Team breakdowns' })
			.getByText('Auto Climb', { exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole('region', { name: 'Team breakdowns' }).locator('ul.large'),
	).toHaveCount(9);
	await expect(
		page
			.getByRole('region', { name: 'Team breakdowns' })
			.locator('ul.large li')
			.first(),
	).toHaveCSS('min-height', '72px');
});
