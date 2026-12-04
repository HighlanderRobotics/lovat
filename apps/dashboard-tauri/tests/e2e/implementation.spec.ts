import { expect, test } from '@playwright/test';

test('new match views switch alliance and open the raw-report timeline', async ({
	page,
}) => {
	await page.goto('/dashboard/matches/post/blue?match=3');
	await page.getByRole('button', { name: 'Red', exact: true }).click();
	await expect(page).toHaveURL(/post\/red\?match=3$/);
	await page.getByRole('button', { name: 'Blue', exact: true }).click();
	await page
		.getByRole('button', { name: 'Reports for 114', exact: true })
		.click();
	await expect(page).toHaveURL(/post\/reports\?match=3$/);
	await page
		.getByRole('button', { name: 'Open raw report by Alan X', exact: true })
		.first()
		.click();
	await page.getByRole('button', { name: 'Timeline', exact: true }).click();
	await expect(
		page.getByText('Left the starting zone', { exact: true }),
	).toBeVisible();
});

test('picklists can be created, unlocked and reordered', async ({ page }) => {
	await page.goto('/dashboard/home');
	await page.getByRole('button', { name: 'Picklists', exact: true }).click();
	const search = page.getByRole('textbox', { name: 'Search picklists' });
	await search.fill('DCMP 2nd');
	await expect(
		page.getByRole('button', { name: 'DCMP 2nd Pick', exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole('button', { name: 'DCMP 1st Pick', exact: true }),
	).toHaveCount(0);
	await search.clear();
	await page
		.getByRole('button', { name: 'Create picklist', exact: true })
		.first()
		.click();
	await page
		.getByRole('textbox', { name: 'Name', exact: true })
		.fill('Review picks');
	await page
		.getByRole('slider', { name: 'Total Points', exact: true })
		.press('ArrowRight');
	await page
		.getByRole('button', { name: 'Create Picklist', exact: true })
		.click();
	await expect(page.getByText('Review picks', { exact: true })).toBeVisible();
	await page
		.getByRole('button', { name: 'Picklist settings', exact: true })
		.click();
	await page
		.getByRole('button', { name: 'Unlock Picklist', exact: true })
		.click();
	await page.getByRole('button', { name: 'Unlock', exact: true }).click();
	await expect(page).toHaveURL(/picklists\/manual$/);
	const second = page.locator(
		'.design-frame > .design-page [data-review-team="114"]',
	);
	await expect(second).toHaveCSS('order', '1');
	await second.press('Alt+ArrowUp');
	await expect(second).toHaveCSS('order', '0');
});

test('contact validates fields and shows the local confirmation', async ({
	page,
}) => {
	await page.goto('/dashboard/settings');
	await page.getByRole('button', { name: 'Contact us', exact: true }).click();
	await page.getByRole('button', { name: 'Send Message', exact: true }).click();
	await expect(
		page.getByText('Enter a subject.', { exact: true }),
	).toBeVisible();
	await page
		.getByRole('textbox', { name: 'Subject', exact: true })
		.fill('Dashboard feedback');
	await page
		.getByRole('textbox', { name: 'Message', exact: true })
		.fill('The new match view looks good.');
	await page.getByRole('button', { name: 'Send Message', exact: true }).click();
	await expect(page.getByText('Message sent', { exact: true })).toBeVisible();
});

test('strategy tabs keep match notes and open the drawing board', async ({
	page,
}) => {
	await page.goto('/dashboard/strategy');
	await page
		.getByRole('button', { name: 'Quick Whiteboard', exact: true })
		.click();
	await expect(
		page.getByRole('img', { name: 'Match whiteboard' }),
	).toBeVisible();
	await page.getByRole('button', { name: 'Notes', exact: true }).click();
	await page
		.getByRole('textbox', { name: 'Match notes', exact: true })
		.fill('Start on the left.');
	await page.getByRole('button', { name: 'Whiteboards', exact: true }).click();
	await page.getByRole('button', { name: 'Notes', exact: true }).click();
	await expect(
		page.getByRole('textbox', { name: 'Match notes', exact: true }),
	).toHaveValue('Start on the left.');
});

test('team rows use logos and team lookup shows extra season photos and public matches', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/rankings');
	const row = page.getByRole('button', { name: /8033 - Highlander Robotics/ });
	await expect(row.locator('img[src="/team-logos/8033.png"]')).toBeVisible();
	await row.click();
	const robot = page.getByRole('img', { name: 'Team 8033 robot', exact: true });
	await expect(robot).toHaveAttribute('src', '/robot-photos/2026-8033.jpg');
	await page
		.getByRole('button', { name: 'Next robot photo', exact: true })
		.click();
	await expect(robot).toHaveAttribute('src', /2026-8033-.+\.jpg$/);
	await page.getByRole('button', { name: 'Overview', exact: true }).click();
	await expect(
		page.getByText('Qualification scores', { exact: true }),
	).toBeVisible();
	await page.getByRole('button', { name: 'Matches', exact: true }).click();
	await page.getByRole('link', { name: /Qualification 3.*107 – 211/ }).click();
	await expect(
		page.getByRole('link', { name: 'View on The Blue Alliance' }),
	).toBeVisible();
});
