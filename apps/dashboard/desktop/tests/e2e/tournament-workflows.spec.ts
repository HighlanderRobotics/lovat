import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });
test('watch groups highlight relevant schedule matches and persist across reloads', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/matches');
	await page.getByRole('button', { name: 'Watch groups', exact: true }).click();
	await page.getByLabel('Group name').fill('First picks');
	await page
		.getByRole('searchbox', { name: 'Search watch teams' })
		.fill('8033');
	await page.getByRole('checkbox', { name: /^8033 / }).check();
	await page.getByRole('button', { name: 'Create group', exact: true }).click();
	await page.getByRole('button', { name: 'Done', exact: true }).click();
	const filter = page
		.getByRole('group', { name: 'Filter watch groups' })
		.getByRole('button', { name: 'First picks' });
	await expect(filter).toBeVisible();
	await expect(page.getByLabel('Watched teams in match').first()).toContainText(
		'First picks · 8033',
	);
	await filter.click();
	await expect(page.locator('[data-match-key]')).not.toHaveCount(0);
	for (const row of await page.locator('[data-match-key]').all())
		await expect(row).toContainText('8033');
	await page.reload();
	await expect(filter).toBeVisible();
});

test('match briefing preserves a private draft and prints only when requested', async ({
	page,
}) => {
	await page.goto('/dashboard/strategy');
	await expect(
		page.getByRole('region', { name: 'Alliance partner readiness' }),
	).toBeVisible();
	await page
		.getByRole('button', { name: 'Open match plan', exact: true })
		.click();
	await page.getByRole('button', { name: 'Briefing', exact: true }).click();
	const brief = page.getByRole('region', { name: 'Match planning brief' });
	await brief.getByLabel('RP priorities').fill('Protect ranking points first');
	await expect(
		brief.getByRole('button', { name: 'Mark huddle ready' }),
	).toBeDisabled();
	for (const item of await brief.getByRole('checkbox').all())
		await item.check();
	await brief.getByRole('button', { name: 'Mark huddle ready' }).click();
	await expect(brief).toContainText('Marked ready');
	await page.evaluate(() => {
		window.print = () => {
			document.body.setAttribute(
				'data-printed',
				document.querySelector('#lovat-brief-print')?.textContent ?? '',
			);
		};
	});
	await brief.getByRole('button', { name: 'Print brief' }).click();
	await expect(page.locator('body')).toHaveAttribute(
		'data-printed',
		/Protect ranking points first/,
	);
	await page.locator('[data-motion-tab=Overview]').click();
	await page.getByRole('button', { name: 'Briefing', exact: true }).click();
	await expect(brief.getByLabel('RP priorities')).toHaveValue(
		'Protect ranking points first',
	);
	await expect(brief).toContainText('Marked ready');
});
