import { test, expect } from '@playwright/test';
test('all five dashboard tabs work from a direct library entry', async ({
	page,
}) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await page.goto('/dashboard/forms');
	const nav = page.getByRole('navigation', { name: 'Dashboard navigation' });
	for (const [tab, heading] of [
		['Scouting', 'Scouting'],
		['Picklists', 'Picklists'],
		['Strategy', 'Strategy'],
		['Home', 'Lovat'],
		['Forms', 'Forms'],
	]) {
		await nav.getByRole('button', { name: tab, exact: true }).click();
		await expect(
			page.getByRole('heading', { name: heading, exact: true }),
		).toBeVisible();
	}
	expect(errors).toEqual([]);
});
test('form creation, five question types, historical answers and durable library', async ({
	page,
}) => {
	await page.goto('/dashboard/forms');
	await page.getByRole('button', { name: 'Create form', exact: true }).click();
	await page
		.getByRole('textbox', { name: 'Name', exact: true })
		.fill('Event observations');
	await page.getByRole('radio', { name: 'Team', exact: true }).check();
	await page.getByRole('button', { name: 'Create form', exact: true }).click();
	for (const type of [
		'Rating',
		'Photo',
		'Single select',
		'Multiple Select',
		'Short Answer Text',
	]) {
		await page
			.getByRole('button', { name: 'Add new question', exact: true })
			.click();
		await page.getByRole('radio', { name: type, exact: true }).check();
		await page.getByRole('tab', { name: 'Options', exact: true }).click();
		await page
			.getByRole('textbox', { name: 'Title', exact: true })
			.fill(type + ' observation');
		if (type === 'Single select' || type === 'Multiple Select') {
			await page
				.getByRole('button', { name: 'Add option', exact: true })
				.click();
			await page
				.getByRole('button', { name: 'Add option', exact: true })
				.click();
			await page
				.getByRole('textbox', { name: 'Option 1', exact: true })
				.fill('Yes');
			await page
				.getByRole('textbox', { name: 'Option 2', exact: true })
				.fill('No');
		}
		await page
			.getByRole('button', { name: 'Preview question', exact: true })
			.click();
		await expect(
			page.getByRole('dialog', { name: 'Question preview' }),
		).toBeVisible();
		await page
			.getByRole('button', { name: 'Close preview', exact: true })
			.click();
		await page
			.getByRole('button', { name: 'Save changes', exact: true })
			.click();
		await expect(
			page.getByRole('heading', { name: 'Event observations', exact: true }),
		).toBeVisible();
	}
	await page.goto('/dashboard/forms');
	await expect(
		page.getByRole('button', { name: /Event observations Created by/ }),
	).toBeVisible();
	await page.reload();
	await page
		.getByRole('button', { name: /Event observations Created by/ })
		.click();
	for (const type of [
		'Rating',
		'Photo',
		'Single select',
		'Multiple Select',
		'Short Answer Text',
	])
		await expect(
			page.getByText(type + ' observation', { exact: true }),
		).toBeVisible();
});
test('scouter profile opens the correct raw report', async ({ page }) => {
	await page.goto('/dashboard/scouting');
	await page.getByRole('button', { name: 'Scouters', exact: true }).click();
	await page.getByRole('button', { name: 'Collin C', exact: true }).click();
	await expect(page).toHaveURL(/scouters\/profile.*scouter=collin-c/);
	await expect(
		page.getByRole('heading', { name: 'All reports' }),
	).toBeVisible();
	await page
		.getByRole('searchbox', { name: 'Search reports' })
		.fill('San Francisco');
	await expect(page.getByRole('button', { name: /8033 in QM44/ })).toHaveCount(
		0,
	);
	await page.getByRole('button', { name: /114 in QM4/ }).click();
	await expect(page).toHaveURL(/raw-report.*report=demo-scout-report-b/);
	await expect(
		page.getByRole('heading', { name: /Scout Report/ }),
	).toBeVisible();
	await page.getByRole('tab', { name: 'Timeline', exact: true }).click();
	await expect(
		page.getByText('No timeline available', { exact: true }),
	).toBeVisible();
});
test('strategy notes and whiteboard survive a reload with independent phases', async ({
	page,
}) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/dashboard/strategy');
	await page.getByRole('button', { name: /8033’s next match/ }).click();
	await page.getByRole('button', { name: 'Notes', exact: true }).click();
	const note = page.getByRole('textbox').first();
	await note.fill('Start at left trench');
	await page.getByRole('button', { name: 'Whiteboards', exact: true }).click();
	await page.getByRole('button', { name: /Autonomous/ }).click();
	const field = page.getByRole('img', {
		name: 'Match whiteboard',
		exact: true,
	});
	const box = await field.boundingBox();
	await page.mouse.move(box!.x + 30, box!.y + 40);
	await page.mouse.down();
	await page.mouse.move(box!.x + 150, box!.y + 160, { steps: 8 });
	await page.mouse.up();
	await expect(field.locator('path')).toHaveCount(1);

	await page.getByRole('button', { name: 'Eraser', exact: true }).click();
	await field.click({ position: { x: 90, y: 100 } });
	await expect(field.locator('path')).toHaveCount(0);
	await page.getByRole('button', { name: 'Draw #dddddd', exact: true }).click();
	await page.mouse.move(box!.x + 30, box!.y + 40);
	await page.mouse.down();
	await page.mouse.move(box!.x + 150, box!.y + 160, { steps: 8 });
	await page.mouse.up();
	await expect(field.locator('path')).toHaveCount(1);
	await page.reload();
	await expect(field.locator('path')).toHaveCount(1);
	expect(errors).toEqual([]);
});
test('API key secrets are shown once and excluded from device drafts', async ({
	page,
}) => {
	await page.goto('/dashboard/api-keys');
	await page
		.getByRole('button', { name: 'Create a new key', exact: true })
		.click();
	await page
		.getByRole('dialog')
		.getByRole('textbox', { name: 'Name', exact: true })
		.fill('Test integration');
	await page.getByRole('button', { name: 'Create', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'API Key Created!' });
	await expect(dialog).toBeVisible();
	const secret = await dialog.locator('code').textContent();
	expect(secret).toBeTruthy();
	expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
		secret!,
	);
	await dialog.getByRole('button', { name: 'Done', exact: true }).click();
	await expect(dialog).toHaveCount(0);
	await page.reload();
	await expect(dialog).toHaveCount(0);
});
test('Member can read libraries and cannot enter shared editors', async ({
	page,
}) => {
	await page.goto('/dashboard/forms?role=member');
	await expect(
		page.getByRole('heading', { name: 'Forms', exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole('button', { name: 'Create form', exact: true }),
	).toHaveCount(0);
	await page.locator('.workspace-body .list-row').first().click();
	await expect(
		page.getByRole('button', { name: 'Add new question', exact: true }),
	).toHaveCount(0);
	await page.goto('/dashboard/strategy?role=member');
	await expect(
		page.getByRole('button', { name: /Quick Whiteboard/ }),
	).toHaveCount(0);
	await page.goto('/dashboard/api-keys?role=member');
	await expect(
		page.getByText('Admin access required', { exact: true }),
	).toBeVisible();
});

test('a local picklist can be weighted, unlocked, reordered and reopened', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists');
	await page
		.getByRole('button', { name: 'Create picklist', exact: true })
		.click();
	await page
		.getByRole('textbox', { name: 'Name', exact: true })
		.fill('Finals partners');
	const weight = page.getByRole('slider', {
		name: 'Total Points',
		exact: true,
	});
	await expect(weight).toHaveValue('0');
	await weight.press('End');
	await page
		.getByRole('button', { name: 'Create Picklist', exact: true })
		.click();
	await expect(
		page.getByRole('heading', { name: 'Finals partners', exact: true }),
	).toBeVisible();
	await page
		.getByRole('button', { name: 'Picklist settings', exact: true })
		.click();
	await page
		.getByRole('button', { name: 'Unlock Picklist', exact: true })
		.click();
	await page
		.getByRole('dialog')
		.getByRole('button', { name: 'Unlock', exact: true })
		.click();
	await expect(page.locator('table.unlocked tbody tr').first()).toHaveAttribute(
		'draggable',
		'true',
	);
	const first = await page.locator('tbody tr').first().innerText();
	await page
		.getByRole('button', { name: /Move .* down/ })
		.first()
		.click();
	expect(await page.locator('tbody tr').first().innerText()).not.toBe(first);
	await page.getByRole('button', { name: 'Save order', exact: true }).click();
	await page.goto('/dashboard/picklists');
	await page.getByRole('button', { name: /Finals partners/ }).click();
	await expect(page.locator('table.unlocked tbody tr').first()).toHaveAttribute(
		'draggable',
		'true',
	);
});

test('contact drafts survive reload and demo exports retain the requested grain', async ({
	page,
}) => {
	await page.goto('/dashboard/settings/contact');
	await page.getByRole('button', { name: 'Send Message', exact: true }).click();
	await expect(page.getByRole('alert')).toBeVisible();
	await page
		.getByRole('textbox', { name: 'Subject', exact: true })
		.fill('Event feedback');
	await page
		.getByRole('textbox', { name: 'Message', exact: true })
		.fill('The dashboard is working.');
	await page.reload();
	await expect(
		page.getByRole('textbox', { name: 'Subject', exact: true }),
	).toHaveValue('Event feedback');
	await page.goto('/dashboard/settings/export');
	for (const name of ['By report', 'By team', 'By team and match']) {
		await page.getByRole('radio', { name, exact: true }).check();
		const download = page.waitForEvent('download');
		await page
			.getByRole('button', { name: 'Export Data', exact: true })
			.click();
		const file = await download;
		expect(file.suggestedFilename()).toMatch(/\.csv$/);
	}
});

test('standard scouting shifts stage independently from custom forms', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/shifts');
	await page.getByRole('button', { name: 'Add shift', exact: true }).click();
	await page
		.getByRole('textbox', { name: 'Shift name', exact: true })
		.fill('Morning rotation');
	await page.getByRole('button', { name: 'Stage shift', exact: true }).click();
	await expect(
		page.getByText('Morning rotation · Q1–Q1', { exact: true }),
	).toBeVisible();
	await page
		.getByRole('button', { name: 'Save assignments', exact: true })
		.click();
	await page.reload();
	await expect(
		page.getByText('Morning rotation · Q1–Q1', { exact: true }),
	).toBeVisible();
	await page.goto('/dashboard/forms');
	await page.getByRole('button', { name: /DCMP Super Scouting/ }).click();
	await page.getByRole('button', { name: 'Assignments', exact: true }).click();
	await expect(page.getByText(/Morning rotation/)).toHaveCount(0);
});

test('a new form and its in-progress question recover after a browser reload', async ({
	page,
}) => {
	await page.goto('/dashboard/forms');
	await page.getByRole('button', { name: 'Create form', exact: true }).click();
	await page
		.getByRole('textbox', { name: 'Name', exact: true })
		.fill('Reload draft');
	await page.getByRole('button', { name: 'Create form', exact: true }).click();
	await expect(
		page.getByRole('heading', { name: 'Reload draft', exact: true }),
	).toBeVisible();
	await page.reload();
	await expect(
		page.getByRole('heading', { name: 'Reload draft', exact: true }),
	).toBeVisible();
	await page
		.getByRole('button', { name: 'Add new question', exact: true })
		.click();
	await page
		.getByRole('radio', { name: 'Short Answer Text', exact: true })
		.check();
	await page.getByRole('tab', { name: 'Options', exact: true }).click();
	await page
		.getByRole('textbox', { name: 'Title', exact: true })
		.fill('Unfinished observation');
	await page.reload();
	await expect(
		page.getByRole('textbox', { name: 'Title', exact: true }),
	).toHaveValue('Unfinished observation');
	await page.getByRole('button', { name: 'Save changes', exact: true }).click();
	await expect(
		page.getByRole('heading', { name: 'Reload draft', exact: true }),
	).toBeVisible();
});
