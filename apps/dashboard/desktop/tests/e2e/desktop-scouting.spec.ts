import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 820 } });

test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		localStorage.setItem(
			'lovat-draft:1:demo:standard-scouting:2026casnf',
			JSON.stringify({
				version: 1,
				value: [
					{
						id: 'opening-shift',
						name: 'Opening',
						level: 'qualification',
						start: 1,
						end: 8,
						slots: { B1: ['collin-c'], R1: ['jack-s'] },
					},
				],
			}),
		);
	});
});

test('desktop coverage uses a wide station table with real filters and drill-down', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1050, height: 820 });
	await page.goto('/dashboard/scouting');
	const panel = page.getByRole('region', { name: 'Match coverage' });
	const table = panel.getByRole('table');
	await expect(table).toBeVisible();
	expect((await table.boundingBox())!.width).toBeGreaterThan(440);
	await expect(
		table.getByRole('columnheader', { name: 'Red 1', exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole('heading', { name: 'Shift details' }),
	).toBeVisible();
	const rail = page.getByRole('navigation', {
		name: 'Desktop Dashboard navigation',
	});
	const redOne = table.getByRole('columnheader', {
		name: 'Red 1',
		exact: true,
	});
	const redTwo = table.getByRole('columnheader', {
		name: 'Red 2',
		exact: true,
	});
	const [first, second, railBox] = await Promise.all([
		redOne.boundingBox(),
		redTwo.boundingBox(),
		rail.boundingBox(),
	]);
	expect(first!.x + first!.width).toBeLessThanOrEqual(second!.x + 1);
	await panel.evaluate((region) => {
		region.scrollTop = 150;
	});
	await expect
		.poll(() => panel.evaluate((region) => region.scrollTop))
		.toBeGreaterThan(0);
	expect(Math.abs((await redOne.boundingBox())!.y - first!.y)).toBeLessThan(2);
	expect(Math.abs((await rail.boundingBox())!.y - railBox!.y)).toBeLessThan(2);
	await panel.evaluate((region) => {
		region.scrollTop = 0;
	});
	const search = page.getByRole('searchbox', {
		name: 'Search qualification coverage',
	});
	await search.fill('Q99999');
	await expect(
		page.getByRole('heading', { name: 'No matching matches' }),
	).toBeVisible();
	await page.getByRole('button', { name: 'Reset filters' }).click();
	await expect(search).toHaveValue('');
	await table.getByRole('button', { name: 'Q1', exact: true }).click();
	await expect(
		page.getByRole('dialog', { name: 'Match scouting focus' }),
	).toBeVisible();
});

test('desktop directory and report history preserve existing Scout actions', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/scouters');
	const screen = page.locator('.desktop-scouting');
	await expect(
		screen.getByRole('heading', { name: 'Scouter directory' }),
	).toBeVisible();
	const archived = screen.getByRole('button', { name: 'Archived scouters' });
	await expect(archived).toHaveText('');
	await screen.getByRole('button', { name: 'Collin C', exact: true }).click();
	await expect(page).toHaveURL(/scouters\/profile.*scouter=collin-c/);
	await expect(
		screen.getByRole('button', { name: 'Rename scouter' }),
	).toBeVisible();
	await expect(
		screen.getByRole('img', { name: 'Flagged report' }),
	).toBeVisible();
	await screen
		.getByRole('searchbox', { name: 'Search reports' })
		.fill('San Francisco');
	await expect(
		screen.getByText('California District Championship'),
	).toHaveCount(0);
	await expect(screen.getByText('San Francisco Regional')).toBeVisible();
});

test('desktop shift fill keeps scouts already assigned and leaves blue on the left', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/shifts');
	const table = page
		.getByRole('region', { name: 'Scouting shift assignments' })
		.getByRole('table');
	const headers = table.getByRole('columnheader');
	await expect(headers.nth(1)).toHaveText('Blue 1');
	await expect(headers.nth(4)).toHaveText('Red 1');
	const row = table.getByRole('row').nth(1);
	const blue = row.getByRole('cell').nth(1);
	const red = row.getByRole('cell').nth(4);
	await expect(blue).toContainText('Collin C');
	await expect(red).toContainText('Jack S');
	await page.getByRole('button', { name: 'Auto assignment' }).click();
	await expect(blue).toContainText('Collin C');
	await expect(red).toContainText('Jack S');
	await expect(
		page.getByRole('button', { name: 'Save assignments' }),
	).toBeEnabled();
});

test('scouting leads can reach the alliance page without leaving Scouting', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting');
	await page
		.getByRole('button', { name: 'Scouting alliances', exact: true })
		.click();
	await expect(page).toHaveURL(/scouting\/alliance/);
	await expect(
		page.getByRole('heading', { name: 'Scouting alliances', exact: true }),
	).toBeVisible();
	await expect(
		page.getByText('Alliances require a connected tournament'),
	).toBeVisible();
	await page.getByRole('button', { name: 'Back to scouting schedule' }).click();
	await expect(
		page.getByRole('region', { name: 'Match coverage' }),
	).toBeVisible();
});

test('non-leads cannot open scouting alliance management', async ({ page }) => {
	await page.goto('/dashboard/scouting?role=member');
	await expect(
		page.getByRole('region', { name: 'Match coverage' }),
	).toBeVisible();
	await expect(
		page.getByRole('button', { name: 'Scouting alliances', exact: true }),
	).toHaveCount(0);
	await page.goto('/dashboard/scouting/alliance?role=member');
	await expect(page.getByText('Scouting lead access required')).toBeVisible();
});
