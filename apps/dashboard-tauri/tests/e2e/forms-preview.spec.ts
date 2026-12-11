import { expect, test } from '@playwright/test';

test('full form preview fits a small phone and scrolls to the last question without saving answers', async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 520 });
	await page.goto('/dashboard/forms');
	await page.getByRole('button', { name: /DCMP Pit Scouting/ }).click();
	const open = page.locator('.workspace-page > header').getByRole('button', {
		name: 'Preview form',
		exact: true,
	});
	await expect(open).toHaveClass(/mg2-icon-button/);
	await expect(open).toHaveText('');
	await open.click();

	const preview = page.getByRole('dialog', {
		name: 'Form preview',
		exact: true,
	});
	const scroll = preview.getByRole('region', { name: 'Preview content' });
	const close = preview.getByRole('button', {
		name: 'Close preview',
		exact: true,
	});
	await expect(
		preview.getByRole('group', { name: 'Rate their electrical reliability' }),
	).toBeVisible();
	await expect(
		preview.getByRole('group', { name: 'Photo of their electrical' }),
	).toBeAttached();
	await expect(
		preview.getByRole('group', { name: 'Have they broken so far?' }),
	).toBeAttached();
	await expect(
		preview.getByRole('group', {
			name: 'What parts of their robot have broken?',
		}),
	).toBeAttached();
	await expect(scroll).toBeFocused();
	await expect(close).toBeInViewport();

	const rating = preview.getByRole('slider', { name: 'Rating' });
	await rating.press('End');
	await expect(preview.locator('output')).toHaveText('10');

	const note = preview.getByRole('textbox', { name: 'Answer' });
	await expect(note).not.toBeInViewport();
	await note.scrollIntoViewIfNeeded();
	await expect(note).toBeInViewport();
	await note.fill('Preview data only');
	await expect(close).toBeInViewport();
	expect(
		await preview.evaluate((node) => {
			const rect = node.getBoundingClientRect();
			return (
				rect.left >= 0 &&
				rect.right <= innerWidth &&
				rect.top >= 0 &&
				rect.bottom <= innerHeight
			);
		}),
	).toBe(true);

	await close.click();
	await expect(open).toBeFocused();
	await open.click();
	await expect(note).toBeEmpty();
});

test('question editor preview supports long choices without clipping or changing the draft', async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 480 });
	await page.goto('/dashboard/forms');
	await page.getByRole('button', { name: /DCMP Pit Scouting/ }).click();
	await page
		.getByRole('button', { name: 'Add new question', exact: true })
		.click();
	await page.getByRole('radio', { name: 'Single select', exact: true }).check();
	await page.getByRole('tab', { name: 'Options' }).click();
	await page
		.getByRole('textbox', { name: 'Title', exact: true })
		.fill('Detailed observation');
	for (let i = 1; i <= 6; i++) {
		await page.getByRole('button', { name: 'Add option' }).click();
		await page
			.getByRole('textbox', { name: 'Option ' + i, exact: true })
			.fill('Choice ' + i);
		await page
			.getByRole('textbox', { name: 'Option ' + i + ' hint', exact: true })
			.fill('A long option hint '.repeat(8));
	}
	await page.getByRole('button', { name: 'Preview question' }).click();
	const preview = page.getByRole('dialog', { name: 'Question preview' });
	const last = preview.getByRole('radio', { name: 'Choice 6' });
	await expect(last).toBeAttached();
	await last.scrollIntoViewIfNeeded();
	await expect(last).toBeInViewport();
	await last.check();
	await expect(last).toBeChecked();
	await expect(
		preview.getByRole('button', { name: 'Close preview' }),
	).toBeInViewport();
	await page.keyboard.press('Escape');
	await expect(preview).not.toBeVisible();
	await expect(
		page.getByRole('textbox', { name: 'Title', exact: true }),
	).toHaveValue('Detailed observation');
});
