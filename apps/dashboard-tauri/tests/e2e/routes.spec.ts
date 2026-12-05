import { test, expect } from '@playwright/test';
test('native tab navigation and Back keep canonical routes', async ({
	page,
}) => {
	await page.goto('/dashboard/forms');
	await page.getByRole('button', { name: 'Home', exact: true }).click();
	await expect(page).toHaveURL(/\/dashboard\/home$/);
	await page.getByRole('button', { name: 'Forms', exact: true }).click();
	await expect(page).toHaveURL(/\/dashboard\/forms$/);
	await page.getByRole('button', { name: /DCMP Pit Scouting/ }).click();
	await page.getByRole('button', { name: 'Responses', exact: true }).click();
	await page.getByRole('button', { name: 'Assignments', exact: true }).click();
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(page).toHaveURL(/\/dashboard\/forms$/);
});
test('key dialogs preserve the library route and Back does not revisit a consumed secret', async ({
	page,
}) => {
	await page.goto('/dashboard/settings');
	await page.getByRole('button', { name: /Lovat API/ }).click();
	await page
		.getByRole('button', { name: 'Create a new key', exact: true })
		.click();
	await expect(page).toHaveURL(/\/dashboard\/api-keys$/);
	await page
		.getByRole('textbox', { name: 'Name', exact: true })
		.fill('Named route key');
	await page.getByRole('button', { name: 'Create key', exact: true }).click();
	await page
		.getByRole('dialog', { name: 'Copy your key now' })
		.getByRole('button', { name: 'Done', exact: true })
		.click();
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(
		page.getByRole('heading', { name: 'Settings', exact: true }),
	).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('legacy review links continue into the native question editor', async ({
	page,
}) => {
	await page.goto('/design/5775-10144');
	await page
		.getByRole('button', { name: 'Add new question', exact: true })
		.click();
	await expect(page).toHaveURL(/\/dashboard\/questions\/type$/);
	await expect(
		page.getByRole('heading', { name: 'New question', exact: true }),
	).toBeVisible();
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(
		page.getByRole('button', { name: 'Add new question', exact: true }),
	).toBeVisible();
});
