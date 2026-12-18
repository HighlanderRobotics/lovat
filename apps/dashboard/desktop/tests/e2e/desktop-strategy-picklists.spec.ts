import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 820 } });

test('desktop picklists have a searchable ranked table and read-only sample draft', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists');
	await page.getByRole('button', { name: /DCMP 1st Pick/ }).click();
	const table = page.getByRole('table');
	await expect(
		table.getByRole('columnheader', { name: 'Pick score', exact: true }),
	).toBeVisible();
	await expect(
		table.getByRole('columnheader', { name: 'Record', exact: true }),
	).toBeVisible();
	await page.getByRole('searchbox', { name: 'Search teams' }).fill('8033');
	await expect(table.locator('tbody tr')).toHaveCount(1);
	await expect(table.locator('tbody')).toContainText('8033');
	await page.getByRole('button', { name: 'Live draft', exact: true }).click();
	const draft = page.getByRole('region', {
		name: 'Sample live draft',
		exact: true,
	});
	await expect(draft).toContainText('SAMPLE');
	await expect(
		draft.getByRole('region', { name: 'Alliance picks' }),
	).toContainText('On clock');
	await expect(
		draft.getByRole('button', { name: /save|pick team|cross off/i }),
	).toHaveCount(0);
	await page.getByRole('button', { name: 'Back to picklist' }).click();
	await expect(
		table.getByRole('columnheader', { name: 'Pick score', exact: true }),
	).toBeVisible();
});

test('desktop strategy rankings and whiteboard use dedicated layouts', async ({
	page,
}) => {
	await page.goto('/dashboard/strategy/rankings');
	const forecast = page.getByRole('table', {
		name: 'Predicted event standings',
	});
	await expect(
		forecast.getByRole('columnheader', { name: 'Projected RP' }),
	).toBeVisible();
	await expect(
		forecast.getByRole('columnheader', { name: 'Projected record' }),
	).toBeVisible();
	await page.getByRole('searchbox', { name: 'Search rankings' }).fill('8033');
	await expect(forecast.locator('tbody tr')).toHaveCount(1);
	await page.goto('/dashboard/strategy');
	await page.getByRole('button', { name: 'Quick whiteboard' }).click();
	const field = page.getByRole('img', { name: 'Match whiteboard' });
	await expect(field).toBeVisible();
	const box = await field.boundingBox();
	expect(box?.width).toBeGreaterThan((box?.height ?? 0) * 1.9);
	await expect(
		page
			.getByRole('toolbar', { name: 'Whiteboard editing tools' })
			.getByRole('button', { name: 'Arrow', exact: true }),
	).toBeVisible();
	await page.getByRole('button', { name: 'Back to plan' }).click();
	await expect(
		page.getByRole('button', { name: 'Quick whiteboard' }),
	).toBeVisible();
});
