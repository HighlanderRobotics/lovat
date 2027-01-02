import { expect, test, type Locator } from '@playwright/test';

const order = (rows: Locator) =>
	rows.evaluateAll((elements) =>
		elements.map((element) => Number((element as HTMLElement).dataset.team)),
	);
const previewEntries = (rows: Locator) =>
	rows.evaluateAll((elements) =>
		elements.map((element) => ({
			team: Number((element as HTMLElement).dataset.team),
			score: element.querySelector('strong')?.textContent,
		})),
	);
const teamSet = (teams: number[]) => [...teams].sort((a, b) => a - b);
const expectedTeams = [114, 5940, 7426, 8033];

test('edit weights to update the weighted preview, save the ranking, and keep manual order on later edits', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists');
	await page
		.getByRole('button', { name: 'Create picklist', exact: true })
		.click();
	await page
		.getByRole('textbox', { name: 'Name', exact: true })
		.fill('Weighted partners');

	// Navigation animates an inert clone of the outgoing page. Read the actual
	// page, never rows from that snapshot, and wait until the destination is
	// visible before reloading it.
	const live = page.locator('.design-frame > .design-page');
	const preview = live.getByRole('region', {
		name: 'Weighted ranking preview',
	});
	const previews = preview.locator('li[data-team]:visible');
	const rankings = live.locator('tbody tr[data-team]');
	const settings = live.getByRole('button', { name: 'Picklist settings' });
	const heading = live.getByRole('heading', { name: 'Weighted partners' });
	const loaded = async (route: 'view' | 'manual', expected: number[]) => {
		await expect(page).toHaveURL(
			new RegExp(`/dashboard/picklists/${route}\\?list=[^&]+$`),
		);
		await expect(heading).toBeVisible();
		await expect(settings).toBeVisible();
		await expect.poll(() => order(rankings)).toEqual(expected);
	};
	await expect
		.poll(() =>
			live
				.getByRole('slider')
				.evaluateAll((nodes) =>
					nodes.map((node) => (node as HTMLInputElement).value),
				),
		)
		.toEqual(Array(16).fill('0'));
	await expect(preview).toContainText('Set at least one weight above zero');
	await live
		.getByRole('slider', { name: 'Total Points', exact: true })
		.press('End');
	await expect
		.poll(async () => teamSet(await order(previews)))
		.toEqual(expectedTeams);
	const before = await previewEntries(previews);
	await live.getByRole('slider', { name: /Camping Defense Time/ }).press('End');
	// Recalculation briefly removes the rows. Capture the new scores and order
	// atomically, and only accept a full result containing the same four teams.
	let weightedOrder: number[] = [];
	await expect
		.poll(async () => {
			const after = await previewEntries(previews);
			weightedOrder = after.map(({ team }) => team);
			return {
				teams: teamSet(weightedOrder),
				scoresChanged: after.some(
					({ team, score }) =>
						before.find((row) => row.team === team)?.score !== score,
				),
			};
		})
		.toEqual({ teams: expectedTeams, scoresChanged: true });
	await page
		.getByRole('button', { name: 'Create Picklist', exact: true })
		.click();
	await loaded('view', weightedOrder);
	const savedUrl = page.url();
	await page.reload();
	await expect(page).toHaveURL(savedUrl);
	await loaded('view', weightedOrder);

	await settings.click();
	await page.getByRole('button', { name: 'Unlock Picklist' }).click();
	await page
		.getByRole('dialog')
		.getByRole('button', { name: 'Unlock', exact: true })
		.click();
	await expect(live.locator('table.unlocked')).toBeVisible();
	await expect.poll(() => order(rankings)).toEqual(weightedOrder);
	await live
		.getByRole('button', { name: `Move ${weightedOrder[0]} down`, exact: true })
		.click();
	const manualOrder = [
		weightedOrder[1],
		weightedOrder[0],
		...weightedOrder.slice(2),
	];
	await expect.poll(() => order(rankings)).toEqual(manualOrder);
	await page.getByRole('button', { name: 'Save order', exact: true }).click();
	await expect(live.getByRole('status')).toContainText('Order saved');

	await settings.click();
	await page.getByRole('button', { name: 'Edit weights and name' }).click();
	await expect(preview).toContainText(
		'Saving weights won’t change your manual order.',
	);
	await page
		.getByRole('slider', { name: /Camping Defense Time/ })
		.press('Home');
	await page.getByRole('button', { name: 'Save changes', exact: true }).click();
	await loaded('manual', manualOrder);
	const manualUrl = page.url();
	await page.reload();
	await expect(page).toHaveURL(manualUrl);
	await loaded('manual', manualOrder);
	await expect(live.locator('table.unlocked')).toBeVisible();
});
