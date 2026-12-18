import { expect, test } from '@playwright/test';

test('desktop Forms uses a workspace table and an independent question editor', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 864 });
	await page.goto('/dashboard/forms');
	const library = page.getByRole('table', { name: 'Workspace forms' });
	await expect(
		library.getByRole('columnheader', { name: 'Target' }),
	).toBeVisible();
	await expect(
		library.getByRole('columnheader', { name: 'Responses' }),
	).toBeVisible();
	expect((await library.boundingBox())!.width).toBeGreaterThan(740);

	await library.getByRole('button', { name: 'DCMP Pit Scouting' }).click();
	const summary = page.getByRole('complementary', { name: 'Form summary' });
	await expect(summary).toBeVisible();
	const [question, side] = await Promise.all([
		page
			.getByRole('button', { name: /Rate their electrical reliability/ })
			.boundingBox(),
		summary.boundingBox(),
	]);
	expect(side!.x).toBeGreaterThan(question!.x + question!.width);
	await page.getByRole('button', { name: 'Add question', exact: true }).click();
	await page.getByRole('radio', { name: 'Rating', exact: true }).click();
	await expect(
		page.getByRole('complementary', { name: 'Question details' }),
	).toBeVisible();
	await page
		.getByRole('textbox', { name: 'Title', exact: true })
		.fill('Drive control');
	await page
		.getByRole('button', { name: 'Save question', exact: true })
		.click();
	await expect(
		page.getByRole('button', { name: /Drive control/ }),
	).toBeVisible();
	await page.getByRole('button', { name: 'Responses', exact: true }).click();
	await expect(
		page.getByRole('complementary', { name: 'Response context' }),
	).toBeVisible();
});

test('phone Forms retains the compact library and question actions', async ({
	page,
}) => {
	await page.setViewportSize({ width: 393, height: 852 });
	await page.goto('/dashboard/forms');
	await expect(
		page.getByRole('table', { name: 'Workspace forms' }),
	).toHaveCount(0);
	await page.getByRole('button', { name: /DCMP Pit Scouting/ }).click();
	await expect(
		page.getByRole('button', { name: 'Add new question', exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole('complementary', { name: 'Form summary' }),
	).toHaveCount(0);
});
