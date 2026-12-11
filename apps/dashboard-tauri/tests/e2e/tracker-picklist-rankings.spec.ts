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
	const rankings = page.locator('tbody tr[data-team]');
	await expect(previews).toHaveCount(4);
	const before = await previewScores(previews);
	await page.getByRole('slider', { name: /Camping Defense Time/ }).press('End');
	await expect.poll(() => previewScores(previews)).not.toEqual(before);
	const weightedOrder = await order(previews);
	await page
		.getByRole('button', { name: 'Create Picklist', exact: true })
		.click();
	await expect.poll(() => order(rankings)).toEqual(weightedOrder);
	await page.reload();
	await expect.poll(() => order(rankings)).toEqual(weightedOrder);

	await page.getByRole('button', { name: 'Picklist settings' }).click();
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

	await page.getByRole('button', { name: 'Picklist settings' }).click();
	await page.getByRole('button', { name: 'Edit weights and name' }).click();
	await expect(preview).toContainText(
		'Saving weights won’t change your manual order.',
	);
	await page
		.getByRole('slider', { name: /Camping Defense Time/ })
		.press('Home');
	await page.getByRole('button', { name: 'Save changes', exact: true }).click();
	await expect.poll(() => order(rankings)).toEqual(manualOrder);
	await page.reload();
	await expect.poll(() => order(rankings)).toEqual(manualOrder);
	await expect(page.locator('table.unlocked')).toBeVisible();
});
