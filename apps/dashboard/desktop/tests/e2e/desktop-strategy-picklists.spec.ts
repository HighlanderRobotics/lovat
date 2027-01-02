import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 820 } });

test('desktop picklists sort, compare and keep local assessments and draft actions', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists');
	const live = page.locator('.design-frame > .design-page');
	await live.getByRole('button', { name: /^DCMP 1st Pick/ }).click();
	const table = live.getByRole('table', { name: 'Tournament picklist' });
	await expect(
		table.getByRole('columnheader', { name: 'Pick score', exact: true }),
	).toBeVisible();
	await expect(
		table.getByRole('columnheader', { name: 'Record', exact: true }),
	).toBeVisible();
	const rows = table.locator('tbody tr[data-team]');
	const order = () =>
		rows.evaluateAll((elements) =>
			elements.map((element) => Number((element as HTMLElement).dataset.team)),
		);
	await expect(rows).toHaveCount(38);
	const original = await order();
	const teamHeader = table.getByRole('columnheader', {
		name: 'Team',
		exact: true,
	});
	await teamHeader.getByRole('button', { name: /^Team/ }).click();
	await expect(teamHeader).toHaveAttribute('aria-sort', 'ascending');
	await expect.poll(order).toEqual([...original].sort((a, b) => a - b));
	await teamHeader.getByRole('button', { name: /^Team/ }).click();
	await expect(teamHeader).toHaveAttribute('aria-sort', 'descending');
	await expect.poll(order).toEqual([...original].sort((a, b) => b - a));
	await teamHeader.getByRole('button', { name: /^Team/ }).click();
	await expect(teamHeader).toHaveAttribute('aria-sort', 'none');
	await expect.poll(order).toEqual(original);
	await expect(
		live.getByRole('button', { name: 'Weighted breakdown' }),
	).toHaveCount(0);
	await live.getByRole('searchbox', { name: 'Search teams' }).fill('8033');
	await expect(rows).toHaveCount(1);
	await expect(rows).toContainText('8033');
	await rows.locator('.team').click();
	await live
		.getByRole('button', { name: 'Edit tier and DNP for 8033' })
		.click();
	const assessment = page.getByRole('dialog', { name: 'Team 8033 assessment' });
	await assessment.getByRole('combobox', { name: /Tier/ }).click();
	await assessment.getByRole('option', { name: 'A', exact: true }).click();
	await assessment
		.getByRole('textbox', { name: 'DNP reason' })
		.fill('Practice observation');
	await assessment.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(
		live.getByRole('complementary', { name: 'Selected team details' }),
	).toContainText('Practice observation');
	await live.getByRole('searchbox', { name: 'Search teams' }).fill('');
	await live.getByRole('button', { name: 'Live draft', exact: true }).click();
	const draft = live.getByRole('region', { name: 'Live draft', exact: true });
	await expect(draft).toContainText('Local practice draft');
	const clock = draft.getByRole('region', { name: 'On the clock' });
	await expect(clock.getByRole('heading')).toHaveText('A1 · First pick');
	const draftRows = draft
		.getByRole('region', { name: 'Draft rankings' })
		.locator('tbody tr');
	await draft
		.getByRole('button', { name: 'Select team 114', exact: true })
		.click();
	await expect(
		draft.getByRole('button', { name: 'Record pick', exact: true }),
	).toBeEnabled();
	await expect(draft.locator('.selection-notes')).toContainText('Notes');
	await expect(draft.locator('.draft-metrics')).toBeVisible();
	await draft.getByRole('button', { name: 'Record pick', exact: true }).click();
	await expect(clock.getByRole('progressbar')).toHaveAttribute(
		'aria-valuenow',
		'1',
	);
	const action = page.getByRole('dialog', { name: /Draft action/ });
	await expect(
		draft
			.getByRole('region', { name: 'Alliance picks' })
			.locator('tbody tr')
			.first(),
	).toContainText('114');
	await expect(clock.getByRole('heading')).toHaveText('A2 · First pick');
	await draft
		.getByRole('button', { name: 'Record draft action for 8033', exact: true })
		.click();
	await action.getByRole('combobox', { name: /Action/ }).click();
	await action.getByRole('option', { name: 'Cross off team' }).click();
	await action.getByRole('button', { name: 'Record action' }).click();
	await expect(draftRows.filter({ hasText: '8033' })).toContainText(
		'Crossed off',
	);
	const visibility = draft.getByRole('group', { name: 'Team visibility' });
	await expect(visibility).toHaveClass(/mg-tab-list/);
	const available = visibility.getByRole('button', { name: /^Available/ });
	await available.click();
	await expect(available).toHaveAttribute('aria-pressed', 'true');
	await expect(draftRows.filter({ hasText: '8033' })).toHaveCount(0);
	await visibility.getByRole('button', { name: 'All', exact: true }).click();
	await expect(available).toHaveAttribute('aria-pressed', 'false');
	await draft.getByRole('button', { name: /Recent actions/ }).click();
	await expect(
		draft.getByRole('region', { name: 'Recent actions' }),
	).toContainText('Crossed off');
	await draft.getByRole('button', { name: 'Undo last action' }).click();
	await expect(draftRows.filter({ hasText: '8033' })).toContainText(
		'Alliance lead',
	);
	await draft
		.getByRole('button', { name: 'Cross off team 8033', exact: true })
		.click();
	await expect(draftRows.filter({ hasText: '8033' })).toContainText(
		'Crossed off',
	);
	await draft.getByRole('button', { name: 'Undo last action' }).click();
	await expect(draftRows.filter({ hasText: '8033' })).toContainText(
		'Alliance lead',
	);
	await live.getByRole('button', { name: 'Back to picklist' }).click();
	await page.reload();
	await live.getByRole('button', { name: 'Live draft', exact: true }).click();
	await expect(
		draft
			.getByRole('region', { name: 'Alliance picks' })
			.locator('tbody tr')
			.first(),
	).toContainText('114');
	await expect(draftRows.filter({ hasText: '8033' })).toContainText(
		'Practice observation',
	);
	await live.getByRole('button', { name: 'Back to picklist' }).click();
	await expect(
		table.getByRole('columnheader', { name: 'Pick score', exact: true }),
	).toBeVisible();
	await expect.poll(order).toEqual(original);
});

test('desktop strategy rankings and whiteboard use dedicated layouts', async ({
	page,
}) => {
	await page.goto('/dashboard/strategy/rankings');
	const forecast = page.getByRole('table', {
		name: 'Predicted event standings',
	});
	await expect(
		forecast.getByRole('columnheader', { name: 'Projected RP' }),
	).toBeVisible();
	await expect(
		forecast.getByRole('columnheader', { name: 'Projected record' }),
	).toBeVisible();
	await page.getByRole('searchbox', { name: 'Search rankings' }).fill('8033');
	await expect(forecast.locator('tbody tr')).toHaveCount(1);
	await page.goto('/dashboard/strategy');
	await page.getByRole('button', { name: 'Quick whiteboard' }).click();
	const field = page.getByRole('img', { name: 'Match whiteboard' });
	await expect(field).toBeVisible();
	const box = await field.boundingBox();
	expect(box?.width).toBeGreaterThan((box?.height ?? 0) * 1.9);
	await expect(
		page
			.getByRole('toolbar', { name: 'Whiteboard editing tools' })
			.getByRole('button', { name: 'Arrow', exact: true }),
	).toBeVisible();
	await page.getByRole('button', { name: 'Back to plan' }).click();
	await expect(
		page.getByRole('button', { name: 'Quick whiteboard' }),
	).toBeVisible();
});

test('live draft records a complete smaller alliance selection and keeps the active slot accurate', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists/view?list=dcmp-first');
	await page.getByRole('button', { name: 'Live draft', exact: true }).click();
	const draft = page.getByRole('region', { name: 'Live draft', exact: true });
	const clock = draft.getByRole('region', { name: 'On the clock' });
	const board = draft.getByRole('region', { name: 'Alliance picks' });
	await draft.getByRole('button', { name: 'Draft settings' }).click();
	const settings = page.getByRole('dialog', { name: 'Draft settings' });
	await settings.getByRole('combobox', { name: 'Alliance count' }).click();
	await settings.getByRole('option', { name: '2', exact: true }).click();
	await settings.getByRole('button', { name: 'Done' }).click();
	await expect(board.locator('tbody tr')).toHaveCount(2);
	const choose = async (number: number, label: string) => {
		await draft
			.getByRole('button', { name: 'Select team ' + number, exact: true })
			.click();
		await clock.getByRole('button', { name: label, exact: true }).click();
	};
	await expect(clock.getByRole('heading')).toHaveText('A1 · First pick');
	await expect(
		board.locator('tbody tr').nth(1).locator('td').nth(1),
	).toHaveText('—');
	await choose(5940, 'Record pick');
	await expect(clock.getByRole('heading')).toHaveText('A2 · First pick');
	await expect(board.locator('tbody tr').nth(1)).toContainText('840');
	await choose(3970, 'Record pick');
	await expect(clock.getByRole('heading')).toHaveText('A2 · Second pick');
	await choose(8033, 'Record pick');
	await expect(clock.getByRole('heading')).toHaveText('A1 · Second pick');
	await clock.getByRole('button', { name: 'Skip this pick' }).click();
	await page
		.getByRole('dialog', { name: 'Skip the current pick?' })
		.getByRole('button', { name: 'Record skip' })
		.click();
	await expect(clock.getByRole('heading')).toHaveText('Draft complete');
	await expect(clock.getByRole('progressbar')).toHaveAttribute(
		'aria-valuenow',
		'4',
	);
	await expect(board.locator('tbody tr').first()).toContainText('Skip');
	await draft
		.getByRole('button', { name: 'Select team 1323', exact: true })
		.click();
	await expect(draft.locator('.selection-notes')).toContainText('Notes');
	await draft.getByRole('button', { name: 'Undo last action' }).click();
	await expect(clock.getByRole('heading')).toHaveText('A1 · Second pick');
});

test('legacy captain-only practice adopts official order and toggles between official and picklist ranks', async ({
	page,
}) => {
	await page.addInitScript(() => {
		const key = 'lovat-draft:1:demo:2026casnf:dcmp-second:live-draft';
		if (!localStorage.getItem(key))
			localStorage.setItem(
				key,
				JSON.stringify({
					version: 1,
					value: {
						baseline: [8033, 5940, 3970, 1323, 840, 7667, 5104],
						actions: [{ team: 8033, slot: 'captain', alliance: 1 }],
						format: 'serpentine',
						allianceCount: 8,
					},
				}),
			);
	});
	await page.goto('/dashboard/picklists/manual?list=dcmp-second');
	await page.getByRole('button', { name: 'Live draft', exact: true }).click();
	const draft = page.getByRole('region', { name: 'Live draft', exact: true });
	const clock = draft.getByRole('region', { name: 'On the clock' });
	const rankings = draft.getByRole('region', { name: 'Draft rankings' });
	const board = draft.getByRole('region', { name: 'Alliance picks' });
	const rows = rankings.locator('tbody tr[data-team]');
	await expect(clock.getByRole('heading')).toHaveText('A1 · First pick');
	await expect(clock).toContainText('Captain 1323');
	await expect(board.locator('tbody tr').first()).toContainText('1323');
	await expect(rows.first()).toHaveAttribute('data-team', '1323');
	await expect(rows.nth(1)).toHaveAttribute('data-team', '5940');
	await expect(rows.nth(2)).toHaveAttribute('data-team', '840');
	const ordering = draft.getByRole('group', { name: 'Draft team order' });
	await expect(ordering).toHaveClass(/mg-tab-list/);
	await ordering.getByRole('button', { name: 'Picklist', exact: true }).click();
	await expect(
		ordering.getByRole('button', { name: 'Picklist', exact: true }),
	).toHaveAttribute('aria-pressed', 'true');
	await expect(rows.first()).toHaveAttribute('data-team', '8033');
	await expect(
		rankings.getByRole('columnheader', { name: 'Qual rank', exact: true }),
	).toBeVisible();
	await draft.getByRole('button', { name: 'Qual rank', exact: true }).click();
	await expect(rows.first()).toHaveAttribute('data-team', '1323');
	await expect(
		rankings.getByRole('columnheader', { name: 'List rank', exact: true }),
	).toBeVisible();
	const choose = async (number: number) => {
		await draft
			.getByRole('button', { name: 'Select team ' + number, exact: true })
			.click();
		await clock
			.getByRole('button', { name: 'Record pick', exact: true })
			.click();
	};
	await choose(5940);
	await expect(clock).toContainText('Captain 840');
	await choose(8033);
	await expect(clock).toContainText('Captain 7667');
	await choose(5104);
	await expect(clock.getByRole('heading')).toHaveText('A4 · First pick');
	const archive = await page.evaluate(() =>
		JSON.parse(
			localStorage.getItem(
				'lovat-draft:1:demo:2026casnf:dcmp-second:live-draft-legacy-setup',
			) ?? 'null',
		),
	);
	expect(archive.value.actions).toEqual([
		{ team: 8033, slot: 'captain', alliance: 1 },
	]);
});

test('replays all 16 accepted selections from the 2026 San Francisco alliance board', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists/manual?list=dcmp-second');
	await page.getByRole('button', { name: 'Live draft', exact: true }).click();
	const draft = page.getByRole('region', { name: 'Live draft', exact: true });
	const clock = draft.getByRole('region', { name: 'On the clock' });
	const board = draft.getByRole('region', { name: 'Alliance picks' });
	const rows = board.locator('tbody tr');
	const expected = [
		[1323, 5940, 253],
		[840, 8033, 10281],
		[7667, 5104, 8016],
		[3970, 114, 1280],
		[2551, 841, 4186],
		[5507, 8852, 4904],
		[5171, 5700, 8840],
		[6506, 649, 2035],
	];
	// https://www.thebluealliance.com/event/2026casnf — final published alliance board
	await expect(clock.getByRole('progressbar')).toHaveAttribute(
		'aria-valuemax',
		'16',
	);
	await expect(rows.first().locator('td').nth(1)).toContainText('1323');
	await expect(rows.nth(1).locator('td').nth(1)).toHaveText('—');
	const choose = async (number: number) => {
		await draft
			.getByRole('button', { name: 'Select team ' + number, exact: true })
			.click();
		await clock
			.getByRole('button', { name: 'Record pick', exact: true })
			.click();
	};
	for (let i = 0; i < 8; i++) {
		await expect(clock.getByRole('heading')).toHaveText(
			'A' + (i + 1) + ' · First pick',
		);
		await expect(clock).toContainText('Captain ' + expected[i][0]);
		await choose(expected[i][1]);
		await expect(rows.nth(i).locator('td').nth(2)).toContainText(
			String(expected[i][1]),
		);
		await expect(clock.getByRole('progressbar')).toHaveAttribute(
			'aria-valuenow',
			String(i + 1),
		);
		if (i === 0) {
			await expect(rows.nth(1).locator('td').nth(1)).toContainText('840');
			await expect(rows.nth(7).locator('td').nth(1)).not.toHaveText('—');
			// Undo removes the implicit captain confirmation, not just the first selection.
			await draft.getByRole('button', { name: 'Undo last action' }).click();
			await expect(clock.getByRole('heading')).toHaveText('A1 · First pick');
			await expect(rows.nth(1).locator('td').nth(1)).toHaveText('—');
			await expect(clock.getByRole('progressbar')).toHaveAttribute(
				'aria-valuenow',
				'0',
			);
			await choose(expected[i][1]);
		}
	}
	for (let i = 7; i >= 0; i--) {
		await expect(clock.getByRole('heading')).toHaveText(
			'A' + (i + 1) + ' · Second pick',
		);
		await choose(expected[i][2]);
		await expect(rows.nth(i).locator('td').nth(3)).toContainText(
			String(expected[i][2]),
		);
	}
	await expect(clock.getByRole('heading')).toHaveText('Draft complete');
	await expect(clock.getByRole('progressbar')).toHaveAttribute(
		'aria-valuenow',
		'16',
	);
	for (let i = 0; i < 8; i++) {
		for (let j = 0; j < 3; j++)
			await expect(
				rows
					.nth(i)
					.locator('td')
					.nth(j + 1),
			).toContainText(String(expected[i][j]));
	}
});

test('double-click records one pick and optional four-team alliances add a forward third round', async ({
	page,
}) => {
	await page.goto('/dashboard/picklists/manual?list=dcmp-second');
	await page.getByRole('button', { name: 'Live draft', exact: true }).click();
	const draft = page.getByRole('region', { name: 'Live draft', exact: true });
	const clock = draft.getByRole('region', { name: 'On the clock' });
	const board = draft.getByRole('region', { name: 'Alliance picks' });
	await draft.getByRole('button', { name: 'Draft settings' }).click();
	const settings = page.getByRole('dialog', { name: 'Draft settings' });
	await settings.getByRole('combobox', { name: 'Alliance count' }).click();
	await settings.getByRole('option', { name: '2', exact: true }).click();
	await settings.getByRole('checkbox', { name: 'Four-team alliances' }).check();
	await settings.getByRole('button', { name: 'Done' }).click();
	await expect(clock.getByRole('progressbar')).toHaveAttribute(
		'aria-valuemax',
		'6',
	);
	await expect(
		board.getByRole('columnheader', { name: 'Pick 3' }),
	).toBeVisible();
	const clickTeam = async (number: number) =>
		draft
			.getByRole('button', { name: 'Select team ' + number, exact: true })
			.dblclick();
	await clickTeam(1323); // cannot pick the current captain
	await expect(clock.getByRole('progressbar')).toHaveAttribute(
		'aria-valuenow',
		'0',
	);
	await clickTeam(5940);
	await expect(clock.getByRole('heading')).toHaveText('A2 · First pick');
	await expect(clock.getByRole('progressbar')).toHaveAttribute(
		'aria-valuenow',
		'1',
	);
	await draft.locator('tr[data-team="8033"] td.rank').dblclick();
	await expect(clock.getByRole('heading')).toHaveText('A2 · Second pick');
	await clickTeam(10281);
	await expect(clock.getByRole('heading')).toHaveText('A1 · Second pick');
	await clickTeam(253);
	await expect(clock.getByRole('heading')).toHaveText('A1 · Third pick');
	await clickTeam(7667);
	await expect(clock.getByRole('heading')).toHaveText('A2 · Third pick');
	await clickTeam(5104);
	await expect(clock.getByRole('heading')).toHaveText('Draft complete');
	await expect(clock.getByRole('progressbar')).toHaveAttribute(
		'aria-valuenow',
		'6',
	);
	await expect(
		board.locator('tbody tr').first().locator('td').nth(4),
	).toContainText('7667');
	await expect(
		board.locator('tbody tr').nth(1).locator('td').nth(4),
	).toContainText('5104');
	await draft.getByRole('button', { name: 'Draft settings' }).click();
	await expect(
		settings.getByRole('checkbox', { name: 'Four-team alliances' }),
	).toBeDisabled();
	await settings.getByRole('button', { name: 'Done' }).click();
	await page.reload();
	await page.getByRole('button', { name: 'Live draft', exact: true }).click();
	await expect(clock.getByRole('heading')).toHaveText('Draft complete');
	await expect(
		board.getByRole('columnheader', { name: 'Pick 3' }),
	).toBeVisible();
});
