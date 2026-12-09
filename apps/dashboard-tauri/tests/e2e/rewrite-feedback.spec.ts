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

test('8033-003: Alliances uses the same refresh icon and busy behavior as Match Schedule', async ({
	page,
}) => {
	await page.goto('/dashboard/scouting/matches');
	const scheduleRefresh = page.getByRole('button', {
		name: 'Refresh match schedule',
	});
	const iconPath = await scheduleRefresh.locator('img').getAttribute('src');
	await page.goto('/dashboard/alliances?latency=650');
	const refresh = page.getByRole('button', {
		name: 'Refresh alliances',
		exact: true,
	});
	const icon = refresh.locator('img');
	const empty = page.getByText('Alliance selections haven’t been posted');
	const loading = page.getByRole('status', { name: 'Loading alliances' });
	await expect(refresh).toBeEnabled();
	await expect(icon).toHaveAttribute('src', iconPath!);
	await expect(empty).toBeVisible();
	await refresh.press('Enter');
	await expect(refresh).toBeDisabled();
	await expect(icon).toHaveCSS('animation-duration', '0.8s');
	await expect(loading).toBeVisible();
	await expect(empty).toHaveCount(0);
	await expect(refresh).toBeEnabled();
	await expect(loading).toHaveCount(0);
	await expect(empty).toBeVisible();

	await page.emulateMedia({ reducedMotion: 'reduce' });
	await refresh.click();
	await expect(refresh).toBeDisabled();
	await expect(icon).toHaveCSS('animation-name', 'none');
	await expect(icon).toHaveCSS('opacity', '0.5');
	await expect(refresh).toBeEnabled();
});
