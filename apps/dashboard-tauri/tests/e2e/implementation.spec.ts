import { test, expect } from '@playwright/test';
test('Member can preview saved questions without an editor or mutation controls', async ({
	page,
}) => {
	await page.goto('/dashboard/forms?role=member');
	await page.getByRole('button', { name: /DCMP Pit Scouting/ }).click();
	await page
		.getByRole('button', { name: /Rate their electrical reliability/ })
		.click();
	await expect(
		page.getByRole('dialog', { name: 'Question preview' }),
	).toBeVisible();
	await expect(
		page.getByRole('button', { name: 'Save changes', exact: true }),
	).toHaveCount(0);
	await page
		.getByRole('button', { name: 'Close preview', exact: true })
		.click();
	await page
		.getByRole('button', { name: 'Form settings', exact: true })
		.click();
	await expect(
		page.getByRole('textbox', { name: 'Name', exact: true }),
	).toBeDisabled();
	await expect(
		page.getByRole('button', { name: 'Delete form', exact: true }),
	).toHaveCount(0);
});
test('historical response shows original choice labels and opens its demo photo', async ({
	page,
}) => {
	await page.goto('/dashboard/forms');
	await page.getByRole('button', { name: /DCMP Pit Scouting/ }).click();
	await page.getByRole('button', { name: 'Responses', exact: true }).click();
	await page.getByRole('button', { name: /8033.*Collin C/ }).click();
	await expect(page.getByText('No', { exact: true })).toBeVisible();
	await page
		.getByRole('button', { name: 'Open response photo', exact: true })
		.click();
	await expect(
		page.getByRole('dialog', { name: 'Response photo' }).getByRole('img'),
	).toBeVisible();
	await page.getByRole('button', { name: 'Close photo', exact: true }).click();
	await page
		.getByRole('button', { name: 'Void response', exact: true })
		.click();
	await page
		.getByRole('dialog')
		.getByRole('button', { name: 'Cancel', exact: true })
		.click();
	await expect(page.getByText(/· Voided/)).toHaveCount(0);
});
test('source rules preserve All except semantics and persist their summary', async ({
	page,
}) => {
	await page.goto('/dashboard/settings/team-source');
	await page.getByRole('button', { name: 'Select all', exact: true }).click();
	const team = page.getByRole('checkbox', { name: 'Team 8033', exact: true });
	await team.uncheck();
	await page
		.getByRole('button', { name: 'Apply changes', exact: true })
		.click();
	await expect(
		page.getByRole('button', { name: /Team Source All except 1 teams/ }),
	).toBeVisible();
	await page.getByRole('button', { name: /Team Source/ }).click();
	await expect(
		page.getByRole('checkbox', { name: 'Team 8033', exact: true }),
	).not.toBeChecked();
	await expect(
		page.getByRole('checkbox', { name: 'Team 5940', exact: true }),
	).toBeChecked();
});
test('personal name changes survive returning to Settings', async ({
	page,
}) => {
	await page.goto('/dashboard/settings');
	await page.getByRole('button', { name: /Demo Lead.*demo.lead/ }).click();
	await page.getByRole('button', { name: 'Rename', exact: true }).click();
	await page
		.getByRole('dialog')
		.getByRole('textbox', { name: 'Name', exact: true })
		.fill('New name');
	await page
		.getByRole('dialog')
		.getByRole('button', { name: 'Save', exact: true })
		.click();
	await page.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(
		page.getByRole('button', { name: /New name.*demo.lead/ }),
	).toBeVisible();
});
test('automatic assignment respects per-scouter limits and saves the staged result', async ({
	page,
}) => {
	await page.goto('/dashboard/forms');
	await page.getByRole('button', { name: /DCMP Pit Scouting/ }).click();
	await page.getByRole('button', { name: 'Assignments', exact: true }).click();
	await page
		.getByRole('button', { name: 'Manage assignments', exact: true })
		.click();
	await page
		.getByRole('button', { name: '＋ Add scouter', exact: true })
		.click();
	await page
		.getByRole('group', { name: 'Add scouter' })
		.getByRole('button', { name: 'Jack S', exact: true })
		.click();
	await page
		.getByRole('spinbutton', { name: 'Maximum teams per scouter', exact: true })
		.fill('1');
	await page
		.getByRole('button', { name: 'Auto assignment', exact: true })
		.click();
	await expect(
		page.getByText(/teams remain unassigned. Save to apply/),
	).toBeVisible();
	await page
		.getByRole('button', { name: 'Save assignments', exact: true })
		.click();
	await expect(
		page.getByText('Assignments saved', { exact: true }),
	).toBeVisible();
	const max = await page.evaluate(() => {
		const record = JSON.parse(
			localStorage.getItem('lovat-draft:1:demo:forms')!,
		);
		const counts: Record<string, number> = {};
		for (const names of Object.values(
			record.value[0].assignments,
		) as string[][])
			for (const name of names) counts[name] = (counts[name] ?? 0) + 1;
		return Math.max(0, ...Object.values(counts));
	});
	expect(max).toBe(1);
});
