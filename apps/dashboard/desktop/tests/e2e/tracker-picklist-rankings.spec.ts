import { expect, test, type Locator } from '@playwright/test';

const order = (rows: Locator) =>
	rows.evaluateAll((elements) =>
		elements.map((element) => Number((element as HTMLElement).dataset.team)),
	);
const previewScores = (rows: Locator) =>
	rows.locator('strong').allTextContents();

test('edit weights to update the weighted preview, save the ranking, and keep manual order on later edits', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists');
	await page
		.getByRole('button', { name: 'Create picklist', exact: true })
		.click();
	await page
		.getByRole('textbox', { name: 'Name', exact: true })
		.fill('Weighted partners');

	const preview = page.getByRole('region', {
		name: 'Weighted ranking preview',
	});
	const previews = preview.locator('li[data-team]');
	// Navigation animates an inert clone of the outgoing page. Read the actual
	// page, never rows from that snapshot, and wait until the destination is
	// visible before reloading it.
	const live = page.locator('.design-frame > .design-page');
	const rankings = live.locator('tbody tr[data-team]');
	const settings = live.getByRole('button', { name: 'Picklist settings' });
	const heading = live.getByRole('heading', { name: 'Weighted partners' });
	const loaded = async (route: 'view' | 'manual', expected: number[]) => {
		await expect(page).toHaveURL(
			new RegExp(`/dashboard/picklists/${route}\\?list=[^&]+$`),
		);
		await expect(heading).toBeVisible();
		await expect(settings).toBeVisible();
		await expect.poll(() => order(rankings)).toEqual(expected);
	};
	await expect(previews).toHaveCount(4);
	const before = await previewScores(previews);
	await page.getByRole('slider', { name: /Camping Defense Time/ }).press('End');
	await expect.poll(() => previewScores(previews)).not.toEqual(before);
	const weightedOrder = await order(previews);
	await page
		.getByRole('button', { name: 'Create Picklist', exact: true })
		.click();
	await loaded('view', weightedOrder);
	const savedUrl = page.url();
	await page.reload();
	await expect(page).toHaveURL(savedUrl);
	await loaded('view', weightedOrder);

	await settings.click();
	await page.getByRole('button', { name: 'Unlock Picklist' }).click();
	await page
		.getByRole('dialog')
		.getByRole('button', { name: 'Unlock', exact: true })
		.click();
	await page
		.getByRole('button', { name: /Move .* down/ })
		.first()
		.click();
	const manualOrder = await order(rankings);
	expect(manualOrder).not.toEqual(weightedOrder);
	await page.getByRole('button', { name: 'Save order', exact: true }).click();
	await expect(live.getByRole('status')).toContainText('Order saved');

	await settings.click();
	await page.getByRole('button', { name: 'Edit weights and name' }).click();
	await expect(preview).toContainText(
		'Saving weights won’t change your manual order.',
	);
	await page
		.getByRole('slider', { name: /Camping Defense Time/ })
		.press('Home');
	await page.getByRole('button', { name: 'Save changes', exact: true }).click();
	await loaded('manual', manualOrder);
	const manualUrl = page.url();
	await page.reload();
	await expect(page).toHaveURL(manualUrl);
	await loaded('manual', manualOrder);
	await expect(live.locator('table.unlocked')).toBeVisible();
});
