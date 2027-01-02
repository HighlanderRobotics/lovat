import { expect, test } from '@playwright/test';
test.use({ viewport: { width: 1440, height: 900 } });
test('collaborative workspace provides editable notes, layouts, selected teams, drafts and export', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists');
	const live = page.locator('.design-frame > .design-page');
	await live.getByRole('button', { name: /DCMP 1st Pick/ }).click();
	await live.getByRole('button', { name: 'Collaborative workspace' }).click();
	const workspace = live.getByRole('region', {
		name: 'Desktop picklist workspace',
	});
	const table = workspace.getByRole('table', { name: 'Tournament picklist' });
	const row = table.locator('tbody tr[data-team="8033"]');
	await expect(row).toBeVisible();
	await row.getByRole('button', { name: /8033/ }).first().click();
	await expect(
		workspace.getByRole('complementary', { name: 'Selected team details' }),
	).toContainText('8033');
	await row.getByRole('button', { name: 'Add note' }).click();
	const note = page.getByRole('dialog', { name: /Edit note/ });
	await note
		.getByRole('textbox', { name: 'Note' })
		.fill('Strong auto, investigate climb');
	await note.getByRole('button', { name: 'Save note' }).click();
	await expect(row).toContainText('Strong auto, investigate climb');
	await workspace.getByRole('button', { name: 'Columns & weights' }).click();
	const config = page.getByRole('dialog', {
		name: 'Columns, layouts and weighted criteria',
	});
	await config
		.getByRole('textbox', { name: 'Note column name' })
		.fill('Drive team');
	await config.getByRole('button', { name: 'Add note column' }).click();
	await config
		.getByRole('textbox', { name: 'Layout name' })
		.fill('Final picks');
	await config.getByRole('button', { name: 'Save layout' }).click();
	await expect(config).toContainText('Final picks');
	await config.getByRole('button', { name: 'Done' }).click();
	await expect(
		table.getByRole('columnheader', { name: 'Drive team' }),
	).toBeVisible();
	await workspace.getByRole('button', { name: 'Pin 8033' }).click();
	await expect(
		workspace.getByRole('button', { name: 'Pin 8033' }),
	).toHaveAttribute('aria-pressed', 'true');
	await workspace.getByRole('button', { name: 'More actions' }).click();
	await page.getByRole('menuitem', { name: 'Personal draft' }).click();
	await expect(
		workspace.getByRole('button', { name: 'Merge draft' }),
	).toBeVisible();
	await workspace.getByRole('button', { name: 'More actions' }).click();
	await page.getByRole('menuitem', { name: 'Return to master' }).click();
	await workspace.getByRole('button', { name: 'More actions' }).click();
	await page.getByRole('menuitem', { name: 'History' }).click();
	await expect(
		page.getByRole('dialog', { name: 'Picklist revision history' }),
	).toContainText('local edit snapshots');
	await page
		.getByRole('dialog', { name: 'Picklist revision history' })
		.getByRole('button', { name: 'Done' })
		.click();
	await page.reload();
	await expect(row).toContainText('Strong auto, investigate climb');
	await row.getByRole('button', { name: /8033/ }).first().click();
	await expect(
		workspace.getByRole('button', { name: 'Pin 8033' }),
	).toHaveAttribute('aria-pressed', 'true');
});
