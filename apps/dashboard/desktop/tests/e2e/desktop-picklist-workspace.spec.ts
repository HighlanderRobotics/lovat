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
	await expect(
		table
			.locator('thead th')
			.last()
			.getByRole('button', { name: 'Add column', exact: true }),
	).toBeVisible();
	const row = table.locator('tbody tr[data-team="8033"]');
	await expect(row).toBeVisible();
	await row.locator('.team').click();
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
	await expect(note).toHaveAttribute('spellcheck', 'false');
	await note.fill('Short note');
	const initialHeight = (await note.boundingBox())!.height;
	await note.fill(longNote);
	await expect
		.poll(async () => (await note.boundingBox())!.height)
		.toBeGreaterThan(initialHeight);
	await expect
		.poll(() => note.evaluate((el) => el.scrollHeight - el.clientHeight))
		.toBeLessThanOrEqual(1);
	await note.fill('Short note');
	await expect
		.poll(async () => (await note.boundingBox())!.height)
		.toBe(initialHeight);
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
	await workspace
		.getByRole('button', { name: 'Add column', exact: true })
		.click();
	const addMenu = page.getByRole('menu', { name: 'Add column' });
	await expect
		.poll(() =>
			addMenu
				.getByRole('menuitem', { name: 'TBA metric', exact: true })
				.locator('img')
				.evaluate((el: HTMLImageElement) => el.naturalWidth),
		)
		.toBeGreaterThan(0);

	await expect(
		addMenu.getByRole('menuitem', { name: 'Lovat metric', exact: true }),
	).toBeVisible();
	await expect(
		addMenu.getByRole('menuitem', { name: 'TBA metric', exact: true }),
	).toBeVisible();
	await addMenu.getByRole('menuitem', { name: 'Notes', exact: true }).click();
	const addNotes = page.getByRole('dialog', { name: 'Add notes column' });
	await addNotes
		.getByRole('textbox', { name: 'Note column name' })
		.fill('Drive team');
	await addNotes.getByRole('button', { name: 'Add note column' }).click();
	await expect(
		table.getByRole('columnheader', { name: 'Drive team' }),
	).toBeVisible();
	await workspace
		.getByRole('button', { name: 'Add column', exact: true })
		.click();
	await addMenu
		.getByRole('menuitem', { name: 'TBA metric', exact: true })
		.click();
	await addMenu
		.getByRole('menuitem', { name: 'Win rate (%)', exact: true })
		.click();
	await expect(
		table.getByRole('columnheader', { name: 'Win rate (%)' }),
	).toBeVisible();
	await workspace
		.getByRole('button', { name: 'Add column', exact: true })
		.click();
	await addMenu
		.getByRole('menuitem', { name: 'Lovat metric', exact: true })
		.click();
	await expect(
		addMenu.getByRole('menuitem', {
			name: 'Observed immobile role (%)',
			exact: true,
		}),
	).toBeVisible();
	await addMenu
		.getByRole('menuitem', { name: 'Observed immobile role (%)', exact: true })
		.click();
	await addMenu.getByRole('menuitem', { name: 'Average', exact: true }).click();

	await expect(
		table.getByRole('columnheader', {
			name: 'Observed immobile role (%) · Avg',
			exact: true,
		}),
	).toBeVisible();

	await workspace
		.getByRole('button', { name: 'Add column', exact: true })
		.click();
	await addMenu
		.getByRole('menuitem', { name: 'Lovat metric', exact: true })
		.click();
	await expect(
		addMenu.getByRole('menuitem', { name: /Median · Defense/ }),
	).toHaveCount(0);
	await addMenu
		.getByRole('menuitem', { name: 'Defense effectiveness', exact: true })
		.click();
	await expect(
		addMenu.getByRole('menuitem', { name: 'Maximum', exact: true }),
	).toBeVisible();
	await addMenu.getByRole('menuitem', { name: 'Median', exact: true }).click();
	await expect(
		table.getByRole('columnheader', {
			name: 'Defense effectiveness · Median',
			exact: true,
		}),
	).toBeVisible();
	const defense = table.getByRole('columnheader', {
		name: 'Defense effectiveness · Median',
		exact: true,
	});
	await expect(defense.locator('.column-title-main')).toHaveText(
		'Defense effectiveness',
	);
	await expect(defense.locator('.column-statistic')).toHaveText('Median');
	await expect(defense).not.toContainText('1-5');
	await expect(row.locator('td.score')).toHaveCSS('text-align', 'center');
	await workspace.getByRole('button', { name: 'More actions' }).click();
	await page.getByRole('menuitem', { name: 'Layouts & weights' }).click();
	const config = page.getByRole('dialog', { name: 'Layouts and weights' });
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
	await row.locator('.team').click();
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
	const grip = await own.locator('.row-grip').boundingBox();
	const target = await first.locator('.rank-col').boundingBox();
	expect(grip && target).toBeTruthy();
	await page.mouse.move(grip!.x + grip!.width / 2, grip!.y + grip!.height / 2);
	await page.mouse.down();
	await page.mouse.move(
		target!.x + target!.width / 2,
		target!.y + target!.height / 2,
		{ steps: 8 },
	);
	await page.mouse.up();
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
	await own.locator('.row-grip').dragTo(rows.first().locator('.rank-col'));
	await expect(
		workspace.getByRole('button', { name: 'Reset sort' }),
	).toHaveCount(0);
	await expect(rows.first()).toHaveAttribute('data-team', '8033');
	await own.getByRole('button', { name: /Edit note:/ }).click();
	const note = 'Preserve my open draft before removal';
	await own.getByRole('textbox').fill(note);
	await own.locator('.team').click({ button: 'right' });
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

test('metric dropdowns reveal complete per-match statistics and pick score contributions', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists/view?list=dcmp-first&workspace=1');
	const workspace = page.getByRole('region', {
		name: 'Desktop picklist workspace',
	});
	const row = workspace.locator('tr[data-team="8033"]');
	await expect(row).toBeVisible();
	await expect
		.poll(async () => row.locator('.score').innerText())
		.not.toBe('—');
	await row.getByRole('button', { name: 'Details for 8033 · Total' }).click();
	const detail = workspace.getByRole('region', {
		name: 'Metric details for 8033 · Total',
	});
	await expect(detail).toContainText('Std. deviation');
	await expect(detail).toContainText('Auto avg');
	await expect(detail).toContainText('Teleop avg');
	await expect(detail.getByLabel('Per-match breakdown')).toBeVisible();
	await detail.getByRole('button', { name: 'Close metric details' }).click();
	await expect(detail).toHaveCount(0);
	await row
		.getByRole('button', { name: 'Details for 8033 · Pick score' })
		.click();
	await expect(
		workspace.getByRole('region', { name: 'Pick score details for 8033' }),
	).toContainText('weight 3');
});

test('header drag reorders metric and note columns and removal persists', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists/view?list=dcmp-first&workspace=1');
	const workspace = page.getByRole('region', {
		name: 'Desktop picklist workspace',
	});
	const table = workspace.getByRole('table', { name: 'Tournament picklist' });
	const total = table.locator('th[data-column="scout:totalPoints"]');
	const notes = table.getByRole('columnheader', { name: 'Notes', exact: true });
	const score = table.getByRole('columnheader', {
		name: 'Pick score',
		exact: true,
	});
	await expect(total).toBeVisible();
	const row = table.locator('tr[data-team="8033"]');
	await expect(row.locator('.score')).not.toHaveText('—');
	const order = () =>
		table
			.locator('th[data-column]')
			.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
	const initial = await order();
	const grip = notes.getByRole('button', { name: 'Drag Notes column' });
	await page.mouse.move(40, 40);
	await expect(grip).toHaveCSS('opacity', '0');
	const center = (box: { x: number; width: number }) => box.x + box.width / 2;
	const scoreTitle = score.locator('.column-title');
	const scoreBefore = (await scoreTitle.boundingBox())!;
	const notesBefore = (await notes
		.locator('.column-header > span')
		.boundingBox())!;
	expect(
		Math.abs(
			center(scoreBefore) -
				center((await row.locator('td.score').boundingBox())!),
		),
	).toBeLessThanOrEqual(1);

	await notes.hover();
	await expect(grip).toHaveCSS('opacity', '1');
	expect((await grip.boundingBox())!.x).toBeLessThan(
		(await notes.locator('.column-header > span').boundingBox())!.x,
	);
	expect(await scoreTitle.boundingBox()).toEqual(scoreBefore);
	expect(await notes.locator('.column-header > span').boundingBox()).toEqual(
		notesBefore,
	);
	expect(
		Math.abs(
			center((await scoreTitle.boundingBox())!) -
				center((await row.locator('td.score').boundingBox())!),
		),
	).toBeLessThanOrEqual(1);

	await expect(table.locator('.column-actions,.row-action')).toHaveCount(0);
	await grip.scrollIntoViewIfNeeded();
	const from = await grip.boundingBox(),
		to = await score.boundingBox();
	expect(from && to).toBeTruthy();
	await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
	await page.mouse.down();
	await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, {
		steps: 10,
	});
	await expect(notes).toHaveClass(/column-dragging/);
	await expect(row.locator('td.column-dragging')).toHaveCount(1);
	await expect
		.poll(() => score.evaluate((el) => getComputedStyle(el).transform))
		.not.toBe('none');
	await page.mouse.up();
	await expect
		.poll(order)
		.toEqual(['Notes', ...initial.filter((c) => c !== 'Notes')]);
	await total.click({ button: 'right' });
	const menu = workspace.getByRole('menu', { name: 'Total column menu' });
	await menu.getByRole('menuitem', { name: 'Remove column' }).click();
	await expect(total).toHaveCount(0);
	await expect(
		row.getByRole('button', { name: 'Details for 8033 · Total' }),
	).toHaveCount(0);
	await page.reload();
	await expect
		.poll(order)
		.toEqual([
			'Notes',
			...initial.filter((c) => c !== 'Notes' && c !== 'Total · Avg'),
		]);
	await notes.hover();
	await page.mouse.down();
	await expect(
		workspace.getByRole('menu', { name: 'Notes column menu' }),
	).toBeVisible();
	await page.mouse.up();
	await workspace
		.getByRole('menu', { name: 'Notes column menu' })
		.getByRole('menuitem', { name: 'Remove column' })
		.click();
	const confirmation = page.getByRole('dialog', { name: 'Remove note column' });
	await expect(confirmation).toBeVisible();
	await confirmation.getByRole('button', { name: 'Cancel' }).click();
	await expect(notes).toBeVisible();
	await notes.click({ button: 'right' });
	await workspace
		.getByRole('menu', { name: 'Notes column menu' })
		.getByRole('menuitem', { name: 'Remove column' })
		.click();
	await confirmation.getByRole('button', { name: 'Remove column' }).click();
	await expect(notes).toHaveCount(0);
	await expect(table.locator('tbody tr[data-team]')).toHaveCount(38);
});

test('row and column moves notify, undo precisely, and honor the durable opt-out', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists/view?list=dcmp-first&workspace=1');
	const workspace = page.getByRole('region', {
		name: 'Desktop picklist workspace',
	});
	const table = workspace.getByRole('table', { name: 'Tournament picklist' });
	const rows = table.locator('tr[data-team]');
	const row = table.locator('tr[data-team="8033"]');
	await expect(rows).toHaveCount(38);
	await expect(row.locator('.score')).not.toHaveText('—');
	const original = await rows.evaluateAll((els) =>
		els.map((el) => el.getAttribute('data-team')),
	);
	const rowGrip = row.locator('.row-grip');
	await rowGrip.dragTo(rows.first().locator('.rank-col'));
	await expect(rows.first()).toHaveAttribute('data-team', '8033');
	const moveToast = page.locator('.dual-toast');
	await expect(moveToast).toContainText('Moved 8033 from row 2 to 1');
	await moveToast.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect
		.poll(() =>
			rows.evaluateAll((els) => els.map((el) => el.getAttribute('data-team'))),
		)
		.toEqual(original);
	const columns = table.locator('th[data-column]');
	const initialColumns = await columns.evaluateAll((els) =>
		els.map((el) => el.getAttribute('data-column')),
	);
	const notes = table.getByRole('columnheader', { name: 'Notes', exact: true });
	const score = table.getByRole('columnheader', {
		name: 'Pick score',
		exact: true,
	});
	await notes.hover();
	await notes.getByRole('button', { name: 'Drag Notes column' }).dragTo(score);
	await expect(moveToast).toContainText('Moved Notes from column');
	await moveToast.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect
		.poll(() =>
			columns.evaluateAll((els) =>
				els.map((el) => el.getAttribute('data-column')),
			),
		)
		.toEqual(initialColumns);
	await rowGrip.dragTo(rows.first().locator('.rank-col'));
	await expect(moveToast).toContainText('Moved 8033 from row 2 to 1');
	await moveToast
		.getByRole('button', { name: "Don't show again", exact: true })
		.click();
	await page.reload();
	await expect(rows.first()).toHaveAttribute('data-team', '8033');
	await rowGrip.dragTo(rows.nth(1).locator('.rank-col'));
	await expect(rows.nth(1)).toHaveAttribute('data-team', '8033');
	await expect(moveToast).toHaveCount(0);
	await workspace.getByRole('button', { name: 'More actions' }).click();
	await page.getByRole('menuitem', { name: 'Show move notifications' }).click();
	await rowGrip.dragTo(rows.first().locator('.rank-col'));
	await expect(moveToast).toContainText('Moved 8033 from row 2 to 1');
});
