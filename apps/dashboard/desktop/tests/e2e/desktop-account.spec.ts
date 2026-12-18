import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 864 } });

test('desktop account preserves tournament selection and presents workspace controls', async ({
	page,
}) => {
	await page.goto('/dashboard/home');
	await page.getByRole('button', { name: 'Account settings' }).click();
	const workspace = page.getByRole('heading', {
		name: 'Workspace',
		exact: true,
	});
	const account = page.getByRole('heading', { name: 'Account', exact: true });
	await expect(workspace).toBeVisible();
	await expect(account).toBeVisible();
	const [left, right] = await Promise.all([
		workspace.boundingBox(),
		account.boundingBox(),
	]);
	expect(right!.x - left!.x).toBeGreaterThan(340);
	expect(Math.abs(right!.y - left!.y)).toBeLessThan(2);

	await page.getByRole('button', { name: /At tournament/ }).click();
	await expect(
		page.getByRole('heading', { name: 'Available tournaments' }),
	).toBeVisible();
	const search = page.getByRole('searchbox', { name: 'Search tournaments' });
	await search.fill('Championship');
	const choice = page.getByRole('button', {
		name: /FIRST California State Championship/,
	});
	await choice.click();
	await expect(choice).toHaveAttribute('aria-pressed', 'true');
	await expect(
		page.getByRole('button', { name: 'Apply', exact: true }),
	).toBeEnabled();
});

test('desktop Members and API keys keep their role-gated actions', async ({
	page,
}) => {
	await page.goto('/dashboard/members');
	await expect(
		page.getByRole('heading', { name: 'Members', exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole('heading', { name: 'Workspace access', exact: true }),
	).toBeVisible();
	await page.getByRole('searchbox', { name: 'Search members' }).fill('Alex');
	await page.getByRole('button', { name: /Alex M/ }).click();
	await expect(
		page.getByRole('heading', { name: 'Member details', exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole('button', { name: 'Promote to Admin' }),
	).toBeVisible();

	await page.goto('/dashboard/api-keys');
	await expect(
		page.getByRole('heading', { name: 'Manage API keys' }),
	).toBeVisible();
	await expect(
		page.getByText('Demo scoreboard', { exact: true }),
	).toBeVisible();
	await expect(page.getByText('Key security', { exact: false })).toHaveCount(0);
	await page.getByRole('button', { name: 'Create key', exact: true }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
});

test('desktop Welcome fills the window and account setup uses the narrower design panel', async ({
	page,
}) => {
	await page.goto('/onboarding');
	const title = page.getByRole('heading', { name: /Welcome to/ });
	await expect(title).toBeVisible();
	expect((await title.boundingBox())!.x).toBeCloseTo(132, 0);
	await expect(
		page.getByRole('button', { name: 'Sign in', exact: true }),
	).toBeVisible();

	await page.goto('/onboarding?step=username');
	await expect(
		page.getByRole('heading', { name: 'Add your name', exact: true }),
	).toBeVisible();
	const input = page.getByRole('textbox', { name: 'Display name' });
	await input.fill('Example Name');
	const box = await input.boundingBox();
	expect(box!.x).toBeGreaterThan(445);
	expect(box!.x + box!.width).toBeLessThan(995);
	await expect(
		page.getByRole('button', { name: 'Continue', exact: true }),
	).toBeEnabled();
});
