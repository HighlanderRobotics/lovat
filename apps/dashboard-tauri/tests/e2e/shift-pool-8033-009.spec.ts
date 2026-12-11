import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 320, height: 852 } });

test('shift pool keeps long names readable and preserves dropdown and drag assignment', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/shifts');
	await page.getByRole('button', { name: 'Add shift', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'Edit shift' });
	const pool = dialog.locator('[data-shift-station="unassigned"]');
	const redOne = dialog.locator('[data-shift-station="R1"]');
	const redTwo = dialog.locator('[data-shift-station="R2"]');
	const names = ['Alexandria Scout With Several Names', 'Morgan Test Scouter'];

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
		expect(
			await name.evaluate((el) => el.scrollWidth - el.clientWidth),
		).toBeLessThanOrEqual(1);
	}
	expect((await rows.nth(1).boundingBox())!.y).toBeGreaterThan(
		(await rows.nth(0).boundingBox())!.y,
	);

	await pool
		.getByRole('combobox', { name: 'Assign ' + names[0] })
		.selectOption('R1');
	await expect(redOne.getByText(names[0], { exact: true })).toBeVisible();
	await expect(pool.getByText(names[0], { exact: true })).toHaveCount(0);

	const grip = pool.getByRole('button', { name: 'Drag ' + names[1] });
	await grip.scrollIntoViewIfNeeded();
	const from = (await grip.boundingBox())!;
	const to = (await redTwo.boundingBox())!;
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
		steps: 8,
	});
	await page.mouse.up();
	await expect(redTwo.getByText(names[1], { exact: true })).toBeVisible();
	await expect(redOne.getByText(names[0], { exact: true })).toBeVisible();
	await expect(pool.getByText(names[1], { exact: true })).toHaveCount(0);
});
