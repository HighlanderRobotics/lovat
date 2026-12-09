import { expect, test } from '@playwright/test';

test('8033-002: post-match loading and the score are mutually exclusive, then show each official bonus', async ({
	page,
}) => {
	await page.goto(
		'/dashboard/matches/post/blue?match=2026casnf_qm15&latency=650',
	);
	const loading = page.getByRole('status', {
		name: 'Loading match',
		exact: true,
	});
	const score = page.locator('.official-score');
	await expect(loading).toBeVisible();
	await expect(score).toHaveCount(0);
	await expect(score).toBeVisible();
	await expect(loading).toHaveCount(0);

	const red = score.getByRole('group', { name: 'Red bonus ranking points' });
	const blue = score.getByRole('group', { name: 'Blue bonus ranking points' });
	await expect(
		red.getByRole('img', { name: 'Supercharged: earned' }),
	).toBeVisible();
	await expect(
		blue.getByRole('img', { name: 'Supercharged: not earned' }),
	).toBeVisible();
	const markers = score.locator('.rp-circle');
	const bounds = await markers.evaluateAll((circles) =>
		circles.map((circle) => {
			const { width, height, y } = circle.getBoundingClientRect();
			return { width, height, y };
		}),
	);
	expect(bounds).toHaveLength(6);
	expect(bounds[0]!.width).toBeGreaterThan(0);
	expect(bounds[0]!.width).toBe(bounds[0]!.height);
	expect(new Set(bounds.map((box) => JSON.stringify(box))).size).toBe(1);
	await expect(red.getByRole('img')).toHaveCount(3);
	await expect(blue.getByRole('img')).toHaveCount(3);
	await page.getByRole('tab', { name: 'Red', exact: true }).click();
	await expect(red.getByRole('img')).toHaveCount(3);
	await expect(loading).toHaveCount(0);
});

test('8033-003: Alliances refresh is icon-only, labeled, and can be used again', async ({
	page,
}) => {
	await page.goto('/dashboard/alliances');
	const refresh = page.getByRole('button', {
		name: 'Refresh alliances',
		exact: true,
	});
	await expect(refresh).toBeEnabled();
	await expect(
		refresh.locator('.material-symbols-outlined[aria-hidden="true"]'),
	).toBeVisible();
	await expect(page.getByText('Refresh', { exact: true })).toHaveCount(0);
	await refresh.focus();
	await refresh.press('Enter');
	await expect(
		page.getByText('Alliance selections haven’t been posted'),
	).toBeVisible();
	await expect(refresh).toBeEnabled();
});
