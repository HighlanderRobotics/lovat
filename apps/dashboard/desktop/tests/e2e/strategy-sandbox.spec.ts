import { expect, test } from '@playwright/test';

test('sandbox generates a balanced local roster and shows assumptions without misrepresenting missing ratings', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/dashboard/strategy/sandbox');
	const schedule = page.getByRole('region', {
		name: 'Hypothetical schedule controls',
	});
	const comparison = page.getByRole('region', {
		name: 'Hypothetical alliance comparison',
	});
	await expect(schedule).toBeVisible();
	await schedule
		.getByLabel('Roster (team numbers)', { exact: true })
		.fill('10001,10002,10003,10004,10005,10006,10007');
	await schedule.getByLabel('Matches per team', { exact: true }).fill('2');
	await schedule.getByRole('button', { name: 'Generate schedule' }).click();
	const matches = schedule.getByRole('table', {
		name: 'Generated hypothetical schedule',
	});
	await expect(matches.locator('tbody tr')).toHaveCount(3);
	await expect(matches.locator('tbody tr').first()).toContainText('—');
	const standings = schedule.getByRole('table', {
		name: 'Hypothetical tournament standings',
	});
	await expect(standings.locator('tbody tr')).toHaveCount(7);
	await expect(standings.locator('tbody tr').first()).toContainText('0/2');
	await comparison
		.getByLabel('Optional score assumptions', { exact: true })
		.fill(
			'10001 100\n10002 100\n10003 100\n10004 100\n10005 100\n10006 100\n10007 100',
		);
	await comparison
		.getByRole('button', { name: 'Apply assumptions', exact: true })
		.click();
	await expect(matches.locator('tbody tr').first()).toContainText('300.0');
	await expect(standings.locator('tbody tr').first()).toContainText('0-0-2');
	await expect(standings.locator('tbody tr').first()).toContainText('50.0%');
	await schedule
		.getByRole('searchbox', { name: 'Filter hypothetical matches' })
		.fill('10001');
	await expect(
		matches.locator('tbody tr').count(),
	).resolves.toBeGreaterThanOrEqual(2);
	await schedule
		.getByLabel('Roster (team numbers)', { exact: true })
		.fill('1,1,2,3,4,5');
	await schedule.getByRole('button', { name: 'Generate schedule' }).click();
	await expect(schedule.getByRole('alert')).toContainText(
		'appears more than once',
	);
});
