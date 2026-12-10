import { test, expect } from '@playwright/test';

test('schedule uses actual shift boundaries, an exact info icon, and a blurred held-match preview', async ({
	page,
}) => {
	await page.addInitScript(() => {
		const shifts = [
			{
				id: 'shift-one',
				name: 'Opening',
				level: 'qualification',
				start: 1,
				end: 8,
				slots: {
					R1: ['Jack S', 'Leo K', 'Ted E'].map((n) =>
						n.toLowerCase().replaceAll(' ', '-'),
					),
					B1: ['collin-c'],
				},
			},
			{
				id: 'shift-two',
				name: 'Later',
				level: 'qualification',
				start: 9,
				end: 17,
				slots: {},
			},
		];
		localStorage.setItem(
			'lovat-draft:1:demo:standard-scouting:2026casnf',
			JSON.stringify({ version: 1, value: shifts }),
		);
	});
	await page.goto('/dashboard/scouting');
	await expect(
		page.getByRole('heading', { name: 'Quals 1–8', exact: true }),
	).toBeVisible();
	const info = page.getByRole('button', { name: 'Coverage legend' }).first();
	await expect(info.locator('img')).toHaveAttribute('width', '18');
	await expect(info.locator('img')).toHaveAttribute(
		'src',
		'/design-assets/2f645.svg',
	);
	const row = page.locator('.coverage-scroll tbody tr').first();
	await expect(row.locator('td').first().locator('.more')).toHaveText('+2');
	await expect(row.locator('td').first().locator('.markers img')).toHaveCount(
		1,
	);
	await expect(row.locator('td.blue').first().locator('img.done')).toHaveCSS(
		'background-color',
		'rgb(54, 64, 119)',
	);
	const rect = await row.boundingBox();
	await page.mouse.move(rect!.x + 20, rect!.y + 10);
	await page.mouse.down();
	await page.waitForTimeout(550);
	await page.mouse.up();
	const dialog = page.getByRole('dialog', { name: 'Match scouting focus' });
	await expect(dialog).toBeVisible();
	await expect(dialog.locator('.match-preview')).toBeVisible();
	expect(
		await dialog.evaluate(
			(node) => getComputedStyle(node, '::backdrop').backdropFilter,
		),
	).toContain('blur');
	await page.screenshot({ path: '/tmp/lovat-match-hold-preview.png' });
	await expect(dialog.getByRole('button')).toHaveCount(0);
	const second = row.locator('..').locator('tr').nth(1);
	const secondBox = (await second.boundingBox())!;
	await page.mouse.click(secondBox.x + 5, secondBox.y + 5);
	await expect(dialog).toHaveCount(0);
	await second.locator('td button').first().click();
	await expect(
		dialog.getByText('Qualification 2', { exact: true }),
	).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
});

test('pit assignments start with no selected scouters and only add chosen roster members', async ({
	page,
}) => {
	await page.goto('/dashboard/forms');
	await page
		.getByRole('button', { name: 'Create a new form', exact: true })
		.count();
	// Open an existing team-target form through its library entry.
	await page.getByRole('button', { name: /DCMP Pit Scouting/ }).click();
	await page.getByRole('button', { name: 'Assignments', exact: true }).click();
	await page
		.getByRole('button', { name: 'Manage assignments', exact: true })
		.click();
	await expect(page.locator('[data-assignee="Unassigned"]')).toBeVisible();
	await expect(page.locator('[data-assignee="Jack S"]')).toHaveCount(0);
	await page
		.getByRole('button', { name: '＋ Add scouter', exact: true })
		.click();
	await page
		.getByRole('group', { name: 'Add scouter' })
		.getByRole('button', { name: 'Jack S', exact: true })
		.click();
	await expect(page.locator('[data-assignee="Jack S"]')).toBeVisible();
	await expect(page.locator('[data-assignee="Collin C"]')).toHaveCount(0);
	const unassigned = page
		.locator('[data-assignee="Unassigned"] .assignment-team')
		.first();
	const number = await unassigned.locator('strong').textContent();
	await unassigned.dragTo(page.locator('[data-assignee="Jack S"]'));
	await expect(
		page.locator('[data-assignee="Jack S"] .assignment-team'),
	).toContainText(number!);
	await page
		.getByRole('button', { name: 'Save assignments', exact: true })
		.click();
	await page.reload();
	await expect(
		page.locator('[data-assignee="Jack S"] .assignment-team'),
	).toContainText(number!);
	await expect(page.locator('[data-assignee="Collin C"]')).toHaveCount(0);
});

test('completed Home shows the last match and the no-upcoming card', async ({
	page,
}) => {
	await page.goto('/dashboard/home?scenario=completed');
	await expect(page.getByText('Last match', { exact: true })).toBeVisible();
	await expect(page.locator('.no-upcoming-card')).toContainText(
		'No more upcoming matches for your team',
	);
	await page.screenshot({ path: '/tmp/lovat-home-completed.png' });
});

test('Scouter history spans events and survives rename, archive and restore', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/scouters');
	const section = page.locator('.workspace-page');
	const archiveIcon = section.getByRole('button', {
		name: 'Archived scouters',
		exact: true,
	});
	await expect(
		page.getByRole('navigation', { name: 'Dashboard navigation' }),
	).toBeVisible();
	await expect(archiveIcon.locator('svg')).toBeVisible();
	await expect(archiveIcon).toHaveText('');
	await section.getByRole('button', { name: 'Collin C', exact: true }).click();
	await expect(page).toHaveURL(/scouters\/profile.*scouter=collin-c/);
	await expect(
		section.getByRole('heading', { name: 'Collin C', exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole('navigation', { name: 'Dashboard navigation' }),
	).toHaveCount(0);
	await expect(
		section.getByText('California District Championship', { exact: false }),
	).toBeVisible();
	await expect(
		section.getByText('San Francisco Regional', { exact: false }),
	).toBeVisible();
	await expect(
		section
			.getByRole('button', { name: /8033 in QM44/ })
			.getByRole('img', { name: 'Flagged report' }),
	).toBeVisible();
	await expect(
		section
			.getByRole('button', { name: /114 in QM4/ })
			.getByRole('img', { name: 'Flagged report' }),
	).toHaveCount(0);
	await section
		.getByRole('searchbox', { name: 'Search reports' })
		.fill('San Francisco');
	await expect(
		section.getByText('California District Championship', { exact: false }),
	).toHaveCount(0);
	await section.getByRole('searchbox', { name: 'Search reports' }).fill('');
	await section.getByRole('button', { name: /114 in QM4/ }).click();
	await expect(page).toHaveURL(/raw-report.*report=demo-scout-report-b/);
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await section
		.getByRole('button', { name: 'Rename scouter', exact: true })
		.click();
	const rename = page.getByRole('dialog', { name: 'Rename scouter' });
	await rename
		.getByRole('textbox', { name: 'Name', exact: true })
		.fill('Collin QA');
	await rename.getByRole('button', { name: 'Rename', exact: true }).click();
	await expect(
		section.getByRole('heading', { name: 'Collin QA', exact: true }),
	).toBeVisible();
	await section
		.getByRole('button', { name: 'Archive scouter', exact: true })
		.click();
	const archive = page.getByRole('dialog', { name: 'Archive Collin QA?' });
	await archive.getByRole('button', { name: 'Cancel', exact: true }).click();
	await expect(
		section.getByRole('heading', { name: 'Collin QA', exact: true }),
	).toBeVisible();
	await section
		.getByRole('button', { name: 'Archive scouter', exact: true })
		.click();
	await archive.getByRole('button', { name: 'Archive', exact: true }).click();
	await expect(
		section.getByRole('heading', { name: 'Collin QA · Archived' }),
	).toBeVisible();
	await expect(
		section.getByRole('button', { name: /8033 in QM44/ }),
	).toBeVisible();
	await section.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(
		section.getByRole('button', { name: 'Collin QA', exact: true }),
	).toHaveCount(0);
	await archiveIcon.click();
	await expect(page).toHaveURL(/scouters\/archived/);
	await expect(
		page.getByRole('navigation', { name: 'Dashboard navigation' }),
	).toHaveCount(0);
	await section.getByRole('button', { name: 'Collin QA', exact: true }).click();
	await expect(
		section.getByRole('button', { name: /114 in QM4/ }),
	).toBeVisible();
	await section
		.getByRole('button', { name: 'Restore scouter', exact: true })
		.click();
	await expect(
		section.getByRole('heading', { name: 'Collin QA', exact: true }),
	).toBeVisible();
	await section.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(
		section.getByText('No archived scouters', { exact: true }),
	).toBeVisible();
	await section.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(
		section.getByRole('button', { name: 'Collin QA', exact: true }),
	).toBeVisible();
});

test('Scouting opens the existing QR scanner', async ({ page }) => {
	await page.goto('/dashboard/scouting');
	await page.getByRole('button', { name: 'Scan QR code', exact: true }).click();
	await expect(page).toHaveURL(/\/scan_qr_codes\/?$/);
	await expect(
		page.getByText('Scan QR codes from Lovat Collection'),
	).toBeVisible();
});

test('edit shift centers the dialog and adds a scouter to the unassigned pool', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/shifts');
	await page.getByRole('button', { name: 'Add shift', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'Edit shift' });
	await expect(dialog).toBeVisible();
	const pool = dialog.locator('[data-shift-station="unassigned"]');
	await expect(pool.locator('.shift-scout')).toHaveCount(0);
	await expect
		.poll(async () => {
			const bounds = (await dialog.boundingBox())!;
			return Math.abs(bounds.y + bounds.height / 2 - 426);
		})
		.toBeLessThan(12);
	await dialog
		.getByRole('button', { name: 'Add scouters', exact: true })
		.click();
	await dialog
		.getByRole('textbox', { name: 'Scouter name', exact: true })
		.fill('New Fixture Scout');
	await dialog.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(pool.locator('.shift-scout')).toHaveCount(1);
	await expect(pool).toContainText('New Fixture Scout');
});
