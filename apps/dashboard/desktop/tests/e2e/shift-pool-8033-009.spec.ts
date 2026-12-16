import { expect, test, type Locator } from '@playwright/test';

test.use({ viewport: { width: 320, height: 852 } });

async function expectBlueLeftOfRed(blue: Locator, red: Locator) {
	await expect(blue).toBeVisible();
	await expect(red).toBeVisible();
	// Both rectangles must come from the same animation frame while the dialog opens.
	const { blueRight, redLeft, yDifference } = await blue.evaluate((station) => {
		const red = station.parentElement!.querySelector(
			':scope > [data-shift-station^="R"], :scope > [data-overview-station^="R"]',
		)!;
		const blueBox = station.getBoundingClientRect();
		const redBox = red.getBoundingClientRect();
		return {
			blueRight: blueBox.right,
			redLeft: redBox.left,
			yDifference: Math.abs(blueBox.y - redBox.y),
		};
	});
	expect(blueRight).toBeLessThan(redLeft);
	expect(yDifference).toBeLessThan(1);
}

test('shift assignment pairs blue left and red right without wrapping scouter names', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/shifts');
	await page.getByRole('button', { name: 'Add shift', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'Edit shift' });
	const pool = dialog.locator('[data-shift-station="unassigned"]');
	const station = (name: string) =>
		dialog.locator(`[data-shift-station="${name}"]`);
	const blueOne = station('B1');
	const redOne = station('R1');
	const names = [
		'Alexandria Scout With Several Names',
		'MorganVeryLongSingleWordTestScouter',
	];

	for (let i = 1; i <= 3; i++) {
		await expectBlueLeftOfRed(station(`B${i}`), station(`R${i}`));
	}

	for (const name of names) {
		await pool
			.getByRole('button', { name: 'Add scouters', exact: true })
			.click();
		await pool.getByRole('textbox', { name: 'Scouter name' }).fill(name);
		await pool.getByRole('button', { name: 'Add', exact: true }).click();
		await expect(pool.getByText(name, { exact: true })).toBeVisible();
	}

	const rows = pool.locator('.shift-scout');
	for (let index = 0; index < names.length; index++) {
		const row = rows.nth(index);
		const name = row.getByText(names[index], { exact: true });
		const bounds = (await row.boundingBox())!;
		const label = (await name.boundingBox())!;
		expect(label.width).toBeGreaterThan(125);
		expect(label.x).toBeGreaterThan(bounds.x);
		expect(label.x + label.width).toBeLessThan(bounds.x + bounds.width);
		await expect(name).toHaveCSS('white-space', 'nowrap');
		await expect(name).toHaveCSS('overflow', 'hidden');
		await expect(name).toHaveCSS('text-overflow', 'ellipsis');
		expect(label.height).toBeLessThanOrEqual(20);
	}
	expect((await rows.nth(1).boundingBox())!.y).toBeGreaterThan(
		(await rows.nth(0).boundingBox())!.y,
	);

	const picker = pool.getByRole('combobox', { name: 'Assign ' + names[0] });
	await pool.getByRole('button', { name: 'Drag ' + names[0] }).focus();
	await page.keyboard.press('Tab');
	await expect(picker).toBeFocused();
	await picker.selectOption('B1');
	const longLabel = blueOne.getByText(names[0], { exact: true });
	await expect(longLabel).toBeVisible();
	await expect(longLabel).toHaveCSS('text-overflow', 'ellipsis');
	expect(
		await longLabel.evaluate((el) => el.scrollWidth > el.clientWidth),
	).toBe(true);
	await expect(blueOne.locator('.mg2-avatar')).toHaveCSS('width', '32px');
	await expect(blueOne.locator('.shift-scout').first()).toHaveCSS(
		'border-top-color',
		'rgb(54, 64, 119)',
	);
	await expect(pool.getByText(names[0], { exact: true })).toHaveCount(0);

	const grip = pool.getByRole('button', { name: 'Drag ' + names[1] });
	await grip.scrollIntoViewIfNeeded();
	const from = (await grip.boundingBox())!;
	const to = (await redOne.boundingBox())!;
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
		steps: 8,
	});
	await page.mouse.up();
	await expect(redOne.getByText(names[1], { exact: true })).toBeVisible();
	await expect(redOne.locator('.shift-scout').first()).toHaveCSS(
		'border-top-color',
		'rgb(121, 63, 62)',
	);
	await expect(longLabel).toBeVisible();
	await expect(pool.getByText(names[1], { exact: true })).toHaveCount(0);

	// Search an existing scouter at the station, rather than adding a duplicate.
	await blueOne.getByRole('button', { name: 'Add scout to B1' }).click();
	const search = blueOne.getByRole('combobox', { name: 'Add scout to B1' });
	await expect(search).toBeFocused();
	await search.fill('Collin C');
	await search.press('ArrowDown');
	await search.press('Enter');
	await expect(blueOne.getByText('Collin C', { exact: true })).toBeVisible();
	await expect(longLabel).toBeVisible();

	await dialog.getByRole('button', { name: 'Stage shift' }).click();
	await page.getByRole('button', { name: 'Save assignments' }).click();
	await expect(page.getByRole('status')).toContainText(
		'Event shift plan saved',
	);
	await page.reload();
	const blueSummary = page.locator('[data-overview-station="B1"]').first();
	const redSummary = page.locator('[data-overview-station="R1"]').first();
	await expect(
		blueSummary.getByText('Collin C', { exact: true }),
	).toBeVisible();
	await expect(blueSummary.getByText(names[0], { exact: true })).toHaveCSS(
		'white-space',
		'nowrap',
	);
	await expect(redSummary.getByText(names[1], { exact: true })).toHaveCSS(
		'text-overflow',
		'ellipsis',
	);
	await expectBlueLeftOfRed(blueSummary, redSummary);
});
