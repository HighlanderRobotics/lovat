import { test, expect } from '@playwright/test';

test('coverage legend matches the Figma popover, and matrix cells round at the corners', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting');
	const first = page
		.locator('.coverage-scroll tbody tr')
		.first()
		.locator('td')
		.first();
	await expect(first).toHaveCSS('border-top-left-radius', '7px');
	await page.getByRole('button', { name: 'Coverage legend' }).first().click();
	const popover = page.getByRole('dialog', { name: 'How to read this table' });
	await expect(popover).toBeVisible();
	expect((await popover.boundingBox())!.width).toBe(320);
	await expect(popover.locator('.example')).toHaveCount(5);
	await expect(
		popover.getByText(
			'...two people are assigned, but only one has submitted',
			{ exact: true },
		),
	).toBeVisible();
	await page.screenshot({ path: '/tmp/lovat-exact-coverage-legend.png' });
	await popover.getByRole('button', { name: 'Done', exact: true }).click();
	await expect(popover).not.toBeVisible();
	const row = page.locator('.coverage-scroll tbody tr').first();
	await row.locator('button').first().click();
	const focus = page.getByRole('dialog', { name: 'Match scouting focus' });
	await expect(focus).toBeVisible();
	await expect(focus.locator('h2')).toHaveCount(0);
	await expect(
		focus.getByRole('button', { name: 'Done', exact: true }),
	).toHaveCount(0);
	await expect(focus.locator('.alliance .station')).toHaveCount(6);
	await expect(focus.locator('.match-header img')).toHaveAttribute(
		'src',
		'/design-assets/49229.svg',
	);
	await page.mouse.click(5, 10);
	await expect(focus).not.toBeVisible();
	await expect(page.getByRole('dialog', { name: 'Scouting slot' })).toHaveCount(
		0,
	);
});

test('assignment editing opens a standalone page with a bottom save and top-right wand', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting');
	await page
		.getByRole('button', { name: 'Manage assignments', exact: true })
		.click();
	await expect(page).toHaveURL(/scouting\/shifts/);
	await expect(
		page.getByRole('navigation', { name: 'Dashboard navigation' }),
	).toHaveCount(0);
	await expect(page.locator('.workspace-page>header:visible')).toHaveCount(0);
	const save = page.getByRole('button', {
		name: 'Save assignments',
		exact: true,
	});
	await expect(save).toBeVisible();
	expect((await save.boundingBox())!.y).toBeGreaterThan(700);
	await page.getByRole('button', { name: 'Add shift', exact: true }).click();
	await page.getByRole('button', { name: 'Stage shift', exact: true }).click();
	await page
		.getByRole('button', { name: 'Auto assignment', exact: true })
		.click();
	await expect(save).toBeEnabled();
	const redOne = page.locator('.shift-summary [data-overview-station="R1"]');
	await expect(redOne).toHaveText(/Cassie C/);
	await save.click();
	await expect(
		page.getByText('Event shift plan saved on this device.'),
	).toBeVisible();
	await page.reload();
	await expect(redOne).toHaveText(/Cassie C/);
	await page.screenshot({ path: '/tmp/lovat-assignment-editor.png' });
});

test('whiteboard shows an editable full palette, eraser, exit and alliance halos', async ({
	page,
}) => {
	await page.goto('/dashboard/strategy');
	await page.getByRole('button', { name: /8033’s next match/ }).click();
	await page.getByRole('button', { name: 'Whiteboards', exact: true }).click();
	await page.getByRole('button', { name: /Autonomous/ }).click();
	await expect(
		page.getByRole('button', { name: 'Exit whiteboard', exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole('button', { name: 'Undo', exact: true }),
	).toHaveCount(0);
	await expect(page.locator('.team-marker.red')).toHaveCount(3);
	await expect(page.locator('.team-marker.blue')).toHaveCount(3);
	await page.getByRole('button', { name: 'More colors', exact: true }).click();
	await expect(
		page.getByRole('group', { name: 'Color palette' }).locator('.swatch'),
	).toHaveCount(16);
	await page
		.getByRole('group', { name: 'Color palette' })
		.getByRole('button', { name: 'Draw #ff4081', exact: true })
		.click();
	const field = page.getByRole('img', {
		name: 'Match whiteboard',
		exact: true,
	});
	const b = await field.boundingBox();
	await page.mouse.move(b!.x + 25, b!.y + 50);
	await page.mouse.down();
	await page.mouse.move(b!.x + 140, b!.y + 150, { steps: 5 });
	await page.mouse.up();
	await expect(field.locator('path')).toHaveAttribute('stroke', '#ff4081');
	const boardUrl = page.url();
	await page.reload();
	await expect(page).toHaveURL(boardUrl);
	await expect(field.locator('path')).toHaveAttribute('stroke', '#ff4081');
	await expect(
		page.getByText(/your draft is kept|unsynced changes/i),
	).toHaveCount(0);
	await page.getByRole('button', { name: 'Eraser', exact: true }).click();
	await field.click({ position: { x: 82, y: 100 } });
	await expect(field.locator('path')).toHaveCount(0);
	await page.screenshot({ path: '/tmp/lovat-whiteboard-controls.png' });
	await page
		.getByRole('button', { name: 'Exit whiteboard', exact: true })
		.click();
	await expect(field).toHaveCount(0);
});

test('post-match background changes by alliance while cards stay flat', async ({
	page,
}) => {
	await page.goto('/dashboard/matches/post/blue?match=2026casnf_qm1');
	const cards = page.locator('.match-team-card');
	await expect(cards).toHaveCount(3);
	for (const alliance of ['Blue', 'Red', 'Blue']) {
		const tab = page.getByRole('tab', { name: alliance, exact: true });
		await tab.click();
		await expect(tab).toHaveAttribute('aria-selected', 'true');
		await expect(page.locator('html')).toHaveAttribute(
			'data-alliance',
			alliance.toLowerCase(),
		);
		await expect(page.locator('html')).toHaveCSS(
			'background-image',
			/linear-gradient/,
		);
		for (const card of await cards.all())
			await expect(card).toHaveCSS('background-image', 'none');
		for (const note of await page.locator('.note-card').all())
			await expect(note).toHaveCSS('background-image', 'none');
		expect(
			await page
				.locator('.match-pinned')
				.evaluate((node) => getComputedStyle(node, '::before').backgroundImage),
		).toContain('linear-gradient');
	}
});

test('Team Lookup sections animate and Matches embeds complete designed cards', async ({
	page,
}) => {
	await page.goto('/dashboard/team-lookup/overview?team=8033');
	const sections = page.locator('.lookup-sections');
	await sections.getByRole('button', { name: 'Matches', exact: true }).click();
	const schedule = page.locator('.team-match-schedule');
	await expect(schedule).toBeVisible();
	await expect(schedule.locator('.team-lookup-match').first()).toBeVisible();
	const card = schedule.locator('.team-lookup-match').first();
	await expect(card.locator('.desktop-row')).toBeHidden();
	await expect(card.locator(':scope > .alliance')).toHaveCount(2);
	await expect(card.locator(':scope > .alliance').first()).toBeVisible();
	await expect(card.locator(':scope > .alliance .teams button')).toHaveCount(6);
	await expect(schedule.locator('.match-heading img').first()).toHaveAttribute(
		'src',
		'/design-assets/6a8ca.svg',
	);
	await expect(card.locator(':scope > .alliance').first()).toHaveCSS(
		'min-height',
		'42px',
	);
	await expect(
		schedule.locator('.match-heading .status').first(),
	).toBeVisible();
	await page.screenshot({ path: '/tmp/lovat-team-embedded-schedule.png' });
	await sections.getByRole('button', { name: 'Data', exact: true }).click();
	await expect(
		page.getByRole('combobox', { name: /Data source/ }),
	).toBeVisible();
});

test('report flag fills and stays selected after reopening', async ({
	page,
}) => {
	await page.goto('/dashboard/raw-report?report=fixture-flag&team=8033');
	await page.getByRole('button', { name: 'Flag report' }).click();
	const flagged = page.getByRole('button', { name: 'Remove flag' });
	await expect(flagged).toHaveAttribute('aria-pressed', 'true');
	await expect(flagged.locator('.material-symbols-outlined')).toHaveCSS(
		'font-variation-settings',
		'"FILL" 1',
	);
	await page.reload();
	await expect(flagged).toHaveAttribute('aria-pressed', 'true');
	await flagged.click();
	await expect(
		page.getByRole('button', { name: 'Flag report' }),
	).toHaveAttribute('aria-pressed', 'false');
});
