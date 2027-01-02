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
	await expect(
		table.getByRole('columnheader', { name: 'Notes', exact: true }),
	).toBeVisible();
	await expect(table.locator('tbody tr[data-team]')).toHaveCount(38);
	await expect
		.poll(async () => table.locator('td.score').allTextContents())
		.not.toContain('—');
	await expect(row.locator('.team img')).toBeVisible();
	await row.getByRole('button', { name: /^(Add note|Edit note:)/ }).click();
	const note = row.getByRole('textbox', { name: 'Note for 8033 · Notes' });
	await expect(note).toBeFocused();
	await expect(page.getByRole('dialog', { name: /Edit note/ })).toHaveCount(0);
	const longNote =
		'Strong auto, investigate climb timing and intake reliability before alliance selection. Check driver consistency and discuss our preferred starting positions.';
	await note.fill(longNote);
	await note.press('Enter');
	const displayNote = row.locator('.note-cell').first();
	await expect(displayNote).toHaveText(longNote);

	const toggle = row.getByRole('button', {
		name: 'Expand note for 8033 · Notes',
	});
	await expect(toggle).toBeVisible();
	await expect(toggle).toHaveAttribute('aria-expanded', 'false');
	const teamBefore = await row.locator('.team').boundingBox();
	const rankBefore = await row.locator('.rank-number').boundingBox();
	const scoreBefore = await row.locator('.score').evaluate((el) => {
		const range = document.createRange();
		range.selectNodeContents(el);
		return range.getBoundingClientRect().y;
	});
	await toggle.click();
	await expect(
		row.getByRole('button', { name: 'Collapse note for 8033 · Notes' }),
	).toHaveAttribute('aria-expanded', 'true');
	const content = displayNote.locator('.note-content');
	await expect(content).toHaveCSS('white-space', 'pre-wrap');
	await expect
		.poll(() => content.evaluate((el) => el.scrollHeight - el.clientHeight))
		.toBeLessThanOrEqual(1);
	await expect
		.poll(() => displayNote.evaluate((el) => el.clientHeight))
		.toBeGreaterThan(51);
	expect((await row.locator('.team').boundingBox())?.y).toBe(teamBefore?.y);
	expect((await row.locator('.rank-number').boundingBox())?.y).toBe(
		rankBefore?.y,
	);
	expect(
		await row.locator('.score').evaluate((el) => {
			const range = document.createRange();
			range.selectNodeContents(el);
			return range.getBoundingClientRect().y;
		}),
	).toBe(scoreBefore);
	await row
		.getByRole('button', { name: 'Collapse note for 8033 · Notes' })
		.click();
	await expect(toggle).toHaveAttribute('aria-expanded', 'false');

	await workspace
		.getByRole('button', { name: 'Edit Notes', exact: true })
		.click();
	await expect(note).toBeFocused();
	await note.fill('Unsaved draft');
	await note.press('Escape');
	await expect(row).toContainText('Strong auto, investigate climb');
	await expect(row).not.toContainText('Unsaved draft');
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

test('rank is inline, drag order is manual, and row removal is reversible', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists/view?list=dcmp-first&workspace=1');
	const workspace = page.getByRole('region', {
		name: 'Desktop picklist workspace',
	});
	const table = workspace.getByRole('table', { name: 'Tournament picklist' });
	const rows = table.locator('tbody tr[data-team]');
	const own = table.locator('tr[data-team="8033"]');
	await expect(rows).toHaveCount(38);
	await expect(
		table.getByRole('columnheader', { name: 'Event rank', exact: true }),
	).toHaveCount(0);
	await expect(own.locator('.event-rank')).toHaveText('#5');
	await expect(own.locator('.team img')).toBeVisible();
	await expect
		.poll(async () => table.locator('td.score').allTextContents())
		.not.toContain('—');
	const first = rows.first();
	await own.locator('.row-grip').dragTo(first.locator('.rank-col'));
	await expect(rows.first()).toHaveAttribute('data-team', '8033');
	await expect(
		workspace.getByRole('status').filter({ hasText: 'Manual' }),
	).toBeVisible();
	await own.locator('.team').click({ button: 'right' });
	const menu = workspace.getByRole('menu', { name: 'Team 8033 actions' });
	await expect(menu).toBeVisible();
	await menu.getByRole('menuitem', { name: 'Sort by event rank' }).click();
	await expect(
		workspace.getByRole('button', { name: 'Reset sort' }),
	).toBeVisible();
	await expect(rows.first().locator('.event-rank')).toHaveText('#1');
	await workspace.getByRole('button', { name: 'Reset sort' }).click();
	await own.locator('.team').click({ button: 'right' });
	const note = await own.locator('.note-cell').innerText();
	await menu.getByRole('menuitem', { name: 'Remove from picklist' }).click();
	await expect(rows).toHaveCount(37);
	await expect(own).toHaveCount(0);
	await workspace.getByRole('button', { name: 'More actions' }).click();
	await page
		.getByRole('menuitem', { name: 'Restore removed teams (1)' })
		.click();
	await page
		.getByRole('dialog', { name: 'Removed teams' })
		.getByRole('button', { name: 'Restore', exact: true })
		.click();
	await expect(rows).toHaveCount(38);
	await expect(own.locator('.note-cell')).toHaveText(note);
});
