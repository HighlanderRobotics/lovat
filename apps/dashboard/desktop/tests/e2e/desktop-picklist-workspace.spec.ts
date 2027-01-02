import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
test.use({ viewport: { width: 1440, height: 900 } });
test('collaborative workspace provides editable notes, layouts, selected teams, drafts and export', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists');
	const live = page.locator('.design-frame > .design-page');
	await live.getByRole('button', { name: /^DCMP 1st Pick/ }).click();
	const workspace = live.getByRole('region', {
		name: 'Desktop picklist workspace',
	});
	const table = workspace.getByRole('table', { name: 'Tournament picklist' });
	await expect(
		table
			.getByRole('columnheader', { name: 'Team', exact: true })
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
	await expect
		.poll(() =>
			row
				.locator('td.note')
				.first()
				.evaluate((el) => el.getBoundingClientRect().width),
		)
		.toBeGreaterThanOrEqual(260);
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
				.getByRole('menuitem', { name: 'TBA', exact: true })
				.locator('img')
				.evaluate((el: HTMLImageElement) => el.naturalWidth),
		)
		.toBeGreaterThan(0);

	await expect(
		addMenu.getByRole('menuitem', { name: 'Lovat', exact: true }),
	).toBeVisible();
	await expect(
		addMenu.getByRole('menuitem', { name: 'TBA', exact: true }),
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
	await addMenu.getByRole('menuitem', { name: 'TBA', exact: true }).click();
	await addMenu
		.getByRole('menuitem', { name: 'Win rate (%)', exact: true })
		.click();
	await expect(
		workspace.getByRole('status', { name: 'Placing metric' }),
	).toBeVisible();
	await table.getByRole('button', { name: 'Add column', exact: true }).click();
	await expect(
		table.getByRole('columnheader', { name: 'Win rate (%)' }),
	).toBeVisible();
	await workspace
		.getByRole('button', { name: 'Add column', exact: true })
		.click();
	await addMenu.getByRole('menuitem', { name: 'Lovat', exact: true }).click();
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
		workspace.getByRole('status', { name: 'Placing metric' }),
	).toBeVisible();
	await table.getByRole('button', { name: 'Add column', exact: true }).click();

	await expect(
		table.getByRole('columnheader', {
			name: 'Observed immobile role (%) · Avg',
			exact: true,
		}),
	).toBeVisible();

	await workspace
		.getByRole('button', { name: 'Add column', exact: true })
		.click();
	await addMenu.getByRole('menuitem', { name: 'Lovat', exact: true }).click();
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
		workspace.getByRole('status', { name: 'Placing metric' }),
	).toBeVisible();
	await table.getByRole('button', { name: 'Add column', exact: true }).click();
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
	const downloadPromise = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Export CSV', exact: true }).click();
	const download = await downloadPromise;
	expect(download.suggestedFilename()).toContain('-sample.csv');
	const csv = await readFile((await download.path())!, 'utf8');
	expect(csv).toContain('Drive team');
	expect(csv).toContain('Strong auto, investigate climb');
	await expect(
		page.getByRole('button', { name: 'Picklist settings' }),
	).toHaveCount(0);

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
	const scoreTitle = score.locator('.column-title-main');
	const scoreBefore = (await scoreTitle.boundingBox())!;
	const notesBefore = (await notes
		.locator('.column-title-main')
		.boundingBox())!;
	const center = (box: { x: number; width: number }) => box.x + box.width / 2;
	expect(
		Math.abs(
			center(scoreBefore) -
				center((await row.locator('td.score').boundingBox())!),
		),
	).toBeLessThanOrEqual(1);
	await notes.hover();
	await expect(
		table.locator('.column-grip,.column-actions,.row-action'),
	).toHaveCount(0);
	expect(await scoreTitle.boundingBox()).toEqual(scoreBefore);
	expect(await notes.locator('.column-title-main').boundingBox()).toEqual(
		notesBefore,
	);
	const from = await notes.boundingBox(),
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
	await notes.dragTo(score);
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

test('compact metric source menus animate, align header tops, and add scoped form statistics', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists/view?list=dcmp-first&workspace=1');
	const workspace = page.getByRole('region', {
		name: 'Desktop picklist workspace',
	});
	const table = workspace.getByRole('table', { name: 'Tournament picklist' });
	const top = (el: Element) => {
		const range = document.createRange();
		range.selectNodeContents(el);
		return range.getBoundingClientRect().top;
	};
	const single = table
		.getByRole('columnheader', { name: 'Pick score', exact: true })
		.locator('.column-title-main');
	const total = table
		.getByRole('columnheader', { name: 'Total · Avg', exact: true })
		.locator('.column-title-main');
	await expect(total).toBeVisible();
	expect(
		Math.abs((await single.evaluate(top)) - (await total.evaluate(top))),
	).toBeLessThanOrEqual(1);
	await expect(table.locator('thead')).toHaveClass(/two-line-header/);
	expect(
		(await table
			.getByRole('columnheader', { name: 'Pick score', exact: true })
			.boundingBox())!.height,
	).toBeGreaterThanOrEqual(48);
	await workspace
		.getByRole('button', { name: 'Add column', exact: true })
		.click();
	const menu = page.getByRole('menu', { name: 'Add column' });
	await expect(
		menu.getByRole('menuitem', { name: 'Lovat forms', exact: true }),
	).toBeVisible();
	const rootWidth = (await menu.boundingBox())!.width;
	expect(rootWidth).toBeLessThan(220);
	await menu.getByRole('menuitem', { name: 'Lovat', exact: true }).click();
	await expect(menu.locator('.metric-menu-level')).toHaveCSS(
		'animation-name',
		/metric-menu-enter/,
	);
	expect((await menu.boundingBox())!.width).toBeGreaterThan(rootWidth);
	await menu
		.getByRole('menuitem', { name: 'Defense effectiveness', exact: true })
		.click();
	await expect(
		menu.getByRole('menuitem', { name: 'Median', exact: true }),
	).toBeVisible();
	await expect
		.poll(() => menu.evaluate((el) => el.scrollWidth - el.clientWidth))
		.toBeLessThanOrEqual(1);
	await menu
		.getByRole('menuitem', { name: 'Defense effectiveness', exact: true })
		.click();
	await menu.getByRole('menuitem', { name: 'Lovat', exact: true }).click();
	await menu
		.getByRole('menuitem', { name: 'Lovat forms', exact: true })
		.click();
	await menu
		.getByRole('menuitem', { name: 'SF Pit Scouting', exact: true })
		.click();
	const choice = menu.getByRole('menuitem', {
		name: 'Rate their electrical reliability',
		exact: true,
	});
	await expect(choice).toBeVisible();
	await choice.click();
	await menu.getByRole('menuitem', { name: 'Median', exact: true }).click();
	await expect(
		workspace.getByRole('status', { name: 'Placing metric' }),
	).toBeVisible();
	await table.getByRole('button', { name: 'Add column', exact: true }).click();
	const header = table.getByRole('columnheader', {
		name: 'SF Pit Scouting · Rate their electrical reliability · Median',
		exact: true,
	});
	await expect(header).toBeVisible();
	await expect(table.locator('thead')).toHaveClass(/three-line-header/);
	await expect(header.locator('.column-form-name')).toHaveText(
		'SF Pit Scouting',
	);
	await expect(header.locator('.column-title-main')).toHaveText(
		'Rate their electrical reliability',
	);
	await expect(header.locator('.column-statistic')).toHaveText('Median');
	await expect(header).not.toContainText('v1');
	const totalMethod = table
		.getByRole('columnheader', { name: 'Total · Avg', exact: true })
		.locator('.column-statistic');
	expect(
		Math.abs(
			(await totalMethod.evaluate(top)) -
				(await header.locator('.column-statistic').evaluate(top)),
		),
	).toBeLessThanOrEqual(1);
	expect(await header.locator('.column-form-name').evaluate(top)).toBeLessThan(
		await total.evaluate(top),
	);
	expect((await header.boundingBox())!.height).toBeGreaterThanOrEqual(64);
	expect(
		Math.abs(
			(await header.locator('.column-title-main').evaluate(top)) -
				(await single.evaluate(top)),
		),
	).toBeLessThanOrEqual(1);
	const id = await header.getAttribute('data-column');
	const cell = table.locator(
		'tr[data-team="8033"] td[data-column="' + id + '"]',
	);
	await expect(cell).toHaveText('7.0');
	await cell.locator('button').click();
	await expect(workspace.getByLabel('Form rating samples')).toBeVisible();
	await page.reload();
	await expect(cell).toHaveText('7.0');
	await table.locator('tr[data-team="8033"] .team').click();
	await expect(
		workspace.getByRole('complementary', { name: 'Selected team details' }),
	).toContainText('SF Pit Scouting');
});

test('new metric follows cursor and can be inserted before another column or canceled', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists/view?list=dcmp-first&workspace=1');
	const workspace = page.getByRole('region', {
		name: 'Desktop picklist workspace',
	});
	const table = workspace.getByRole('table', { name: 'Tournament picklist' });
	const frame = page.locator('.design-frame'),
		rail = page.locator('.desktop-rail');
	await expect(table).toBeVisible();
	const frameBox = await frame.boundingBox();
	expect(frameBox!.x + frameBox!.width).toBeCloseTo(1440, 0);
	expect(frameBox!.x).toBeCloseTo(208, 0);
	const plus = workspace.getByRole('button', {
		name: 'Add column',
		exact: true,
	});
	const menu = page.getByRole('menu', { name: 'Add column' });
	const choose = async () => {
		await plus.click();
		await menu.getByRole('menuitem', { name: 'Lovat', exact: true }).click();
		await menu
			.getByRole('menuitem', { name: 'Defense effectiveness', exact: true })
			.click();
		await menu.getByRole('menuitem', { name: 'Median', exact: true }).click();
	};
	await choose();
	const ghost = workspace.getByRole('status', { name: 'Placing metric' });
	const header = table.getByRole('columnheader', {
		name: 'Defense effectiveness · Median',
		exact: true,
	});
	await expect(ghost).toBeVisible();
	await expect(header).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(ghost).toHaveCount(0);
	await expect(header).toHaveCount(0);
	await choose();
	const target = table.getByRole('columnheader', {
		name: 'Pick score',
		exact: true,
	});
	const rect = (await target.boundingBox())!;
	await page.mouse.move(rect.x + 5, rect.y + 10);
	await expect(target).toHaveClass(/placing-before/);
	const ghostBefore = await ghost.boundingBox();
	await page.mouse.move(rect.x + 15, rect.y + 14);
	expect((await ghost.boundingBox())!.x).not.toBe(ghostBefore!.x);
	await page.mouse.click(rect.x + 15, rect.y + 14);
	await expect(header).toBeVisible();
	await expect(table.locator('th[data-column]').first()).toHaveAttribute(
		'aria-label',
		'Defense effectiveness · Median',
	);
	await expect(ghost).toHaveCount(0);
});

test('user settings palette dropdown supports all palettes and persists across reload', async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/dashboard/picklists/view?list=dcmp-first&workspace=1');
	const workspace = page.getByRole('region', {
		name: 'Desktop picklist workspace',
	});
	const table = workspace.getByRole('table', { name: 'Tournament picklist' });
	const scoreCells = table.locator('td.score');
	await expect(scoreCells.first()).not.toHaveText('—');
	const style = (el: HTMLElement) => el.style.backgroundColor;
	const returnToPicklist = async () => {
		await page
			.getByRole('complementary', { name: 'Dashboard sidebar' })
			.getByRole('button', { name: 'Picklists', exact: true })
			.click();
		await page
			.getByRole('region', { name: 'Workspace picklists' })
			.locator('.list-row')
			.filter({ hasText: 'DCMP 1st Pick' })
			.click();
	};
	expect(await scoreCells.first().evaluate(style)).toBe('');
	await expect(scoreCells.first()).not.toHaveCSS(
		'border-bottom-color',
		'rgba(0, 0, 0, 0)',
	);
	await page.getByRole('button', { name: 'Account settings' }).click();
	const settings = page.locator('.settings-page');
	const palette = settings.getByRole('combobox', { name: /column colors/i });
	await expect(palette).toContainText('None');
	await palette.click();
	for (const name of [
		'None',
		'Rainbow',
		'Reverse rainbow',
		'Gray',
		'Red',
		'Orange',
		'Yellow',
		'Green',
		'Blue',
		'Purple',
		'Pink',
		'Warm',
		'Cool',
	]) {
		await expect(
			settings.getByRole('option', { name, exact: true }),
		).toHaveCount(1);
	}
	await settings.getByRole('option', { name: 'Purple', exact: true }).click();
	await returnToPicklist();
	await expect
		.poll(() => scoreCells.first().evaluate(style))
		.toBe('rgba(147, 96, 224, 0.64)');
	await expect(scoreCells.first()).toHaveCSS(
		'border-bottom-color',
		'rgba(0, 0, 0, 0)',
	);
	await expect(table.locator('tbody td.note').first()).toHaveCSS(
		'border-bottom-color',
		'rgba(0, 0, 0, 0)',
	);
	await expect
		.poll(() => scoreCells.last().evaluate(style))
		.toBe('rgba(147, 96, 224, 0.1)');
	// The pick cell's translucent heatmap must never blend with scrolled metrics.
	await page.setViewportSize({ width: 1060, height: 820 });
	const scroll = workspace.getByLabel('Picklist table scroll area');
	const rank = table.locator('tbody td.rank-col').first();
	const team = table.locator('tbody td.team-col').first();
	const plus = table.getByRole('button', { name: 'Add column', exact: true });
	const menu = page.getByRole('menu', { name: 'Add column' });
	await plus.click();
	await menu.getByRole('menuitem', { name: 'TBA', exact: true }).click();
	await menu
		.getByRole('menuitem', { name: 'Win rate (%)', exact: true })
		.click();
	await plus.click();
	await expect(
		table.getByRole('columnheader', { name: 'Win rate (%)', exact: true }),
	).toBeAttached();
	await expect
		.poll(() => scroll.evaluate((el) => el.scrollWidth - el.clientWidth))
		.toBeGreaterThan(30);
	await expect(rank).toHaveCSS(
		'background-image',
		/rgba\(147, 96, 224, 0.64\)/,
	);
	await expect(rank).toHaveCSS('background-color', /^rgb\(/);
	await expect(team).toHaveCSS('background-color', /^rgb\(/);
	await page.mouse.move(0, 0);
	const cell = (await rank.boundingBox())!;
	const clip = {
		x: Math.floor(cell.x + 8),
		y: Math.floor(cell.y + 6),
		width: 12,
		height: 12,
	};
	const metric = (await scoreCells.first().boundingBox())!;
	const desired = Math.ceil(metric.x - clip.x + 4);
	await expect
		.poll(() => scroll.evaluate((el) => el.scrollWidth - el.clientWidth))
		.toBeGreaterThanOrEqual(desired);
	const initialPixel = await page.screenshot({ clip, animations: 'disabled' });
	await scroll.evaluate((el, left) => {
		el.scrollLeft = left;
	}, desired);
	await expect
		.poll(() => scroll.evaluate((el) => el.scrollLeft))
		.toBeGreaterThan(30);
	const fixed = (await rank.boundingBox())!;
	expect(Math.abs(fixed.x - cell.x)).toBeLessThanOrEqual(1);
	expect(
		await rank.evaluate((el) => {
			const r = el.getBoundingClientRect();
			return el.contains(
				document.elementFromPoint(r.left + r.width / 2, r.top + 8),
			);
		}),
	).toBe(true);
	const under = (await scoreCells.first().boundingBox())!;
	expect(under.x).toBeLessThanOrEqual(clip.x);
	expect(under.x + under.width).toBeGreaterThan(clip.x + clip.width);
	await expect
		.poll(async () =>
			(await page.screenshot({ clip, animations: 'disabled' })).equals(
				initialPixel,
			),
		)
		.toBe(true);
	await scroll.evaluate((el) => {
		el.scrollLeft = 0;
	});
	await page.reload();
	await expect
		.poll(() => scoreCells.first().evaluate(style))
		.toBe('rgba(147, 96, 224, 0.64)');
	await page.getByRole('button', { name: 'Account settings' }).click();
	await palette.click();
	await settings
		.getByRole('option', { name: 'Reverse rainbow', exact: true })
		.click();
	await returnToPicklist();
	await expect
		.poll(() => scoreCells.first().evaluate(style))
		.toBe('rgba(184, 68, 82, 0.48)');
	await expect
		.poll(() => scoreCells.last().evaluate(style))
		.toBe('rgba(147, 96, 224, 0.48)');
	await page.getByRole('button', { name: 'Account settings' }).click();
	await palette.click();
	await settings.getByRole('option', { name: 'None', exact: true }).click();
	await returnToPicklist();
	await expect.poll(() => scoreCells.first().evaluate(style)).toBe('');
	await expect(scoreCells.first()).not.toHaveCSS(
		'border-bottom-color',
		'rgba(0, 0, 0, 0)',
	);
});

test('add column control stays pinned on horizontal and vertical scroll and appends offscreen', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1060, height: 820 });
	await page.goto('/dashboard/picklists/view?list=dcmp-first&workspace=1');
	const workspace = page.getByRole('region', {
		name: 'Desktop picklist workspace',
	});
	const table = workspace.getByRole('table', { name: 'Tournament picklist' });
	const scroll = workspace.getByLabel('Picklist table scroll area');
	const plus = table.getByRole('button', { name: 'Add column', exact: true });
	const teamHeader = table.getByRole('columnheader', {
		name: 'Team',
		exact: true,
	});
	const menu = page.getByRole('menu', { name: 'Add column' });
	await expect(plus).toBeVisible();
	await expect
		.poll(() => scroll.evaluate((el) => el.scrollWidth - el.clientWidth))
		.toBeGreaterThan(30);
	const initial = (await plus.boundingBox())!;
	const checkPinned = async () => {
		const box = (await plus.boundingBox())!;
		const bounds = (await teamHeader.boundingBox())!;
		expect(Math.abs(box.x - initial.x)).toBeLessThanOrEqual(1);
		expect(Math.abs(box.y - initial.y)).toBeLessThanOrEqual(1);
		expect(bounds.x + bounds.width - box.x - box.width).toBeLessThan(15);
	};
	await scroll.evaluate((el) => {
		el.scrollLeft = el.scrollWidth;
		el.scrollTop = 300;
	});
	await checkPinned();
	await scroll.evaluate((el) => {
		el.scrollLeft = 0;
	});
	await checkPinned();
	await plus.click();
	await menu.getByRole('menuitem', { name: 'TBA', exact: true }).click();
	await menu
		.getByRole('menuitem', { name: 'Win rate (%)', exact: true })
		.click();
	await expect(
		workspace.getByRole('status', { name: 'Placing metric' }),
	).toBeVisible();
	await plus.click();
	await expect(table.locator('thead th[data-column]').last()).toHaveAttribute(
		'aria-label',
		'Win rate (%)',
	);
	await expect(
		workspace.getByRole('status', { name: 'Placing metric' }),
	).toHaveCount(0);
	await scroll.evaluate((el) => {
		el.scrollLeft = el.scrollWidth;
	});
	await checkPinned();
});

test('picklist title has an inline back action and per-list icon; columns minimize and expand without losing data', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists/view?list=dcmp-first&workspace=1');
	const table = page.getByRole('table', { name: 'Tournament picklist' });
	const title = page.getByRole('heading', {
		name: 'DCMP 1st Pick',
		exact: true,
	});
	const back = page.getByRole('button', { name: 'Back', exact: true }).first();
	await expect(title).toBeVisible();
	const titleBox = (await title.boundingBox())!,
		backBox = (await back.boundingBox())!;
	expect(
		Math.abs(titleBox.y + titleBox.height / 2 - backBox.y - backBox.height / 2),
	).toBeLessThanOrEqual(2);
	expect(titleBox.y).toBeGreaterThanOrEqual(16);
	const header = table.getByRole('columnheader', {
		name: 'Pick score',
		exact: true,
	});
	const initialWidth = (await header.boundingBox())!.width;
	const originalScore = await table.locator('td.score').first().innerText();
	await header.click({ button: 'right' });
	await page
		.getByRole('menuitem', { name: 'Minimize column', exact: true })
		.click();
	await expect(header).toHaveClass(/minimized-column/);
	await expect
		.poll(async () => (await header.boundingBox())!.width)
		.toBeLessThan(initialWidth - 10);
	await expect(table.locator('td.score')).toHaveCount(0);
	await page.reload();
	await expect(header).toHaveClass(/minimized-column/);
	await header.getByRole('button', { name: 'Expand Pick score' }).click();
	await expect(table.locator('td.score').first()).toHaveText(originalScore);
	await page
		.getByRole('button', { name: 'Change picklist icon', exact: true })
		.click();
	const picker = page.getByRole('dialog', {
		name: 'Picklist icon',
		exact: true,
	});
	await picker
		.getByRole('group', { name: 'Picklist icon', exact: true })
		.getByRole('button', { name: 'Shield', exact: true })
		.click();
	await picker.getByRole('button', { name: 'Done', exact: true }).click();

	await expect(title.locator('[data-app-glyph="shield"]')).toHaveCount(1);
	await page.reload();
	await expect(title.locator('[data-app-glyph="shield"]')).toHaveCount(1);
	await page
		.getByRole('button', { name: 'Rename picklist', exact: true })
		.click();
	const input = page.getByRole('textbox', {
		name: 'Picklist name',
		exact: true,
	});
	await expect(input).toBeFocused();
	await input.fill('Discarded');
	await input.press('Escape');
	await expect(title).toBeVisible();
	await page
		.getByRole('button', { name: 'Rename picklist', exact: true })
		.click();
	await input.fill('DCMP custom pick');
	await input.press('Enter');
	await expect(
		page.getByRole('heading', { name: 'DCMP custom pick', exact: true }),
	).toBeVisible();
	await page.reload();
	await expect(
		page.getByRole('heading', { name: 'DCMP custom pick', exact: true }),
	).toBeVisible();
	await page.goto('/dashboard/picklists');
	const first = page
		.getByRole('region', { name: 'Workspace picklists' })
		.getByRole('button', { name: /^DCMP custom pick/ });
	const second = page
		.getByRole('region', { name: 'Workspace picklists' })
		.getByRole('button', { name: /^DCMP 2nd Pick/ });
	await expect(first.locator('[data-app-glyph="shield"]')).toHaveCount(1);
	await expect(
		second.locator('[data-app-glyph="format_list_numbered"]'),
	).toHaveCount(1);
});

test('recent picklists show the last three in the sidebar, remember icons and open the new workspace by default', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists');
	const rail = page.getByRole('complementary', { name: 'Dashboard sidebar' });
	const nav = rail.locator('.recent-picklist');
	const list = page.getByRole('region', { name: 'Workspace picklists' });
	for (const name of [
		'DCMP 1st Pick',
		'DCMP 2nd Pick',
		'Pre-DCMP Practice',
		'SF 1st Pick',
	]) {
		await list.getByRole('button', { name: new RegExp('^' + name) }).click();
		await expect(
			page.getByRole('heading', { name, exact: true }),
		).toBeVisible();
		await expect(
			page.getByRole('region', { name: 'Desktop picklist workspace' }),
		).toBeVisible();
		await rail
			.getByRole('button', { name: 'All picklists', exact: true })
			.click();
		await expect(list).toBeVisible();
	}
	await expect(nav).toHaveText([
		'SF 1st Pick',
		'Pre-DCMP Practice',
		'DCMP 2nd Pick',
	]);
	await page.reload();
	await expect(nav).toHaveText([
		'SF 1st Pick',
		'Pre-DCMP Practice',
		'DCMP 2nd Pick',
	]);
	await nav.filter({ hasText: 'DCMP 2nd Pick' }).click();
	await expect(
		page.getByRole('heading', { name: 'DCMP 2nd Pick', exact: true }),
	).toBeVisible();
	await expect(nav.first()).toHaveText('DCMP 2nd Pick');
	await expect(nav.first()).toHaveAttribute('aria-current', 'page');
	await expect(
		page.getByRole('region', { name: 'Desktop picklist workspace' }),
	).toBeVisible();
	await expect(rail).toContainText('Jack Shim');
	await expect(
		page.getByText('Sample preview · simulated scouting metrics and notes'),
	).toHaveCount(0);
});

test('share, duplicate and delete from library replace picklist settings', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists/view?list=dcmp-first');
	const workspace = page.getByRole('region', {
		name: 'Desktop picklist workspace',
	});
	await expect(workspace).toBeVisible();
	await expect(
		page.getByRole('button', { name: 'Picklist settings' }),
	).toHaveCount(0);
	await page.getByRole('button', { name: 'Share', exact: true }).click();
	const share = page.getByRole('dialog', { name: 'Share picklist' });
	await expect(share).toContainText('Team 8033');
	await expect(share.getByRole('region', { name: 'No access' })).toContainText(
		'All scouting leads',
	);
	await expect(share.getByRole('region', { name: 'No access' })).toContainText(
		'All team members',
	);
	const leadChip = share.getByRole('button', {
		name: /All scouting leads, No access/,
	});
	const leadBounds = (await leadChip.boundingBox())!;
	const editBounds = (await share
		.getByRole('region', { name: 'Edit', exact: true })
		.boundingBox())!;
	await page.mouse.move(
		leadBounds.x + leadBounds.width / 2,
		leadBounds.y + leadBounds.height / 2,
	);
	await page.mouse.down();
	await page.mouse.move(
		editBounds.x + editBounds.width / 2,
		editBounds.y + editBounds.height / 2,
		{ steps: 10 },
	);
	const floating = share.locator('.floating-chip');
	await expect(floating).toBeVisible();
	await expect(floating).toContainText('All scouting leads');
	await expect(
		share.getByRole('region', { name: 'Edit', exact: true }),
	).toHaveClass(/over/);
	const floatingBounds = (await floating.boundingBox())!;
	expect(
		Math.abs(
			floatingBounds.y +
				floatingBounds.height / 2 -
				(editBounds.y + editBounds.height / 2),
		),
	).toBeLessThan(12);
	await page.mouse.up();
	await expect(floating).toHaveCount(0);
	await expect(
		share.getByRole('region', { name: 'Edit', exact: true }),
	).toContainText('All scouting leads');
	await share.getByRole('button', { name: 'Add user' }).click();
	await share.getByRole('combobox', { name: 'Team member' }).click();
	await share.getByRole('option', { name: 'Alex M', exact: true }).click();
	await share.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(share.getByRole('region', { name: 'No access' })).toContainText(
		'Alex M',
	);
	await share
		.getByRole('button', { name: /Alex M, No access/ })
		.dragTo(share.getByRole('region', { name: 'View', exact: true }));
	await expect(
		share.getByRole('region', { name: 'View', exact: true }),
	).toContainText('Alex M');
	const teamChip = share.getByRole('button', {
		name: /All team members, No access/,
	});
	const teamBounds = (await teamChip.boundingBox())!;
	const titleBounds = (await share
		.getByRole('heading', { name: 'Share picklist' })
		.boundingBox())!;
	await page.mouse.move(
		teamBounds.x + teamBounds.width / 2,
		teamBounds.y + teamBounds.height / 2,
	);
	await page.mouse.down();
	await page.mouse.move(titleBounds.x + 20, titleBounds.y + 10, { steps: 8 });
	await page.mouse.up();
	await expect(floating).toHaveCount(0);
	await expect(teamChip).toBeVisible();
	await share.getByRole('button', { name: 'Save permissions' }).click();
	await expect(share).not.toBeVisible();
	await expect(
		page.getByRole('button', { name: 'Filters', exact: true }),
	).toHaveCount(0);
	await page.getByRole('button', { name: 'Refresh metrics' }).click();
	const row = workspace.locator('tr[data-team="8033"]');
	await row.getByRole('button', { name: /^(Add note|Edit note:)/ }).click();
	const note = row.getByRole('textbox', { name: 'Note for 8033 · Notes' });
	await note.fill('Duplicate me');
	await note.press('Enter');
	await expect(row).toContainText('Duplicate me');
	await page
		.getByRole('complementary', { name: 'Dashboard sidebar' })
		.getByRole('button', { name: 'All picklists' })
		.click();
	const library = page.getByRole('region', { name: 'Workspace picklists' });
	await library
		.getByRole('button', {
			name: 'Picklist menu for DCMP 1st Pick',
			exact: true,
		})
		.click();
	await page
		.getByRole('menu', { name: 'Picklist menu for DCMP 1st Pick' })
		.getByRole('menuitem', { name: 'Duplicate', exact: true })
		.click();
	await expect(
		page.getByRole('heading', { name: 'DCMP 1st Pick copy', exact: true }),
	).toBeVisible();
	await expect(workspace.locator('tr[data-team="8033"]')).toContainText(
		'Duplicate me',
	);
	await expect(
		page.getByRole('button', { name: 'Delete picklist', exact: true }),
	).toHaveCount(0);
	await page
		.getByRole('complementary', { name: 'Dashboard sidebar' })
		.getByRole('button', { name: 'All picklists' })
		.click();
	const copyMenu = library.getByRole('button', {
		name: 'Picklist menu for DCMP 1st Pick copy',
		exact: true,
	});
	await copyMenu.click();
	await page
		.getByRole('menu', { name: 'Picklist menu for DCMP 1st Pick copy' })
		.getByRole('menuitem', { name: 'Delete', exact: true })
		.click();
	const confirm = page.getByRole('dialog', { name: 'Delete picklist?' });
	await confirm.getByRole('button', { name: 'Cancel' }).click();
	await expect(copyMenu).toBeVisible();
	await copyMenu.click();
	await page
		.getByRole('menu', { name: 'Picklist menu for DCMP 1st Pick copy' })
		.getByRole('menuitem', { name: 'Delete', exact: true })
		.click();
	await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(library).toBeVisible();
	await expect(
		library.getByRole('button', { name: /DCMP 1st Pick copy/ }),
	).toHaveCount(0);
	await expect(
		library.getByRole('button', { name: /^DCMP 1st Pick Created/ }),
	).toBeVisible();
});

test('only notes grow with extra horizontal space', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/dashboard/picklists/view?list=dcmp-first');
	const table = page.getByRole('table', { name: 'Tournament picklist' });
	const wrapper = page.getByLabel('Picklist table scroll area');
	const fixed = table.locator('thead th:not(.note-col)');
	const widths = () =>
		fixed.evaluateAll((cells) =>
			cells.map((cell) => Math.round(cell.getBoundingClientRect().width)),
		);
	const note = table.getByRole('columnheader', { name: 'Notes', exact: true });
	await expect(note).toBeVisible();
	await expect
		.poll(() =>
			wrapper.evaluate((el) => el.style.getPropertyValue('--note-width')),
		)
		.not.toBe('');
	const before = await widths();
	const beforeNote = (await note.boundingBox())!.width;
	await page.setViewportSize({ width: 2100, height: 900 });
	await expect
		.poll(async () => (await note.boundingBox())!.width)
		.toBeGreaterThan(beforeNote + 300);
	await expect.poll(widths).toEqual(before);
	await expect
		.poll(() =>
			wrapper.evaluate((el) =>
				Math.abs(el.clientWidth - el.querySelector('table')!.offsetWidth),
			),
		)
		.toBeLessThanOrEqual(3);
	await note.click({ button: 'right' });
	await page
		.getByRole('menuitem', { name: 'Minimize column', exact: true })
		.click();
	await expect.poll(async () => (await note.boundingBox())!.width).toBe(32);
	await expect.poll(widths).toEqual(before);
	await expect
		.poll(() =>
			wrapper.evaluate(
				(el) => el.clientWidth - el.querySelector('table')!.offsetWidth,
			),
		)
		.toBeGreaterThan(300);
	await note.getByRole('button', { name: 'Expand Notes' }).click();
	await expect
		.poll(async () => (await note.boundingBox())!.width)
		.toBeGreaterThan(beforeNote + 300);
	await expect.poll(widths).toEqual(before);
});
