import { expect, test, type Page } from '@playwright/test';

function selectionProperty(page: Page) {
	return page.evaluate(() =>
		CSS.supports('user-select', 'none') ? 'user-select' : '-webkit-user-select',
	);
}

test.describe('touch dashboard', () => {
	test.use({ hasTouch: true, viewport: { width: 393, height: 852 } });

	test('icons do not offer image actions; tapping and text editing still work', async ({
		page,
	}) => {
		await page.goto('/dashboard/strategy');
		const selection = await selectionProperty(page);
		await expect
			.poll(() => page.evaluate(() => matchMedia('(pointer: coarse)').matches))
			.toBe(true);
		const next = page.getByRole('button', { name: /8033’s next match/ });
		await expect(next.getByText(/8033’s next match/)).toHaveCSS(
			selection,
			'none',
		);
		const icon = next.locator('img');
		if (await page.evaluate(() => CSS.supports('-webkit-user-drag', 'none'))) {
			await expect(icon).toHaveCSS('-webkit-user-drag', 'none');
		}
		if (
			await page.evaluate(() => CSS.supports('-webkit-touch-callout', 'none'))
		) {
			await expect(icon).toHaveCSS('-webkit-touch-callout', 'none');
		}
		await next.tap();
		await page.getByRole('button', { name: 'View notes', exact: true }).tap();
		const note = page
			.getByRole('textbox', { name: /Partner notes for/ })
			.first();
		await expect(note).toHaveCSS(selection, 'text');
		await note.fill('Start near the trench.');
		await note.selectText();
		expect(
			await note.evaluate((node) => {
				const input = node as HTMLTextAreaElement;
				return input.value.slice(input.selectionStart, input.selectionEnd);
			}),
		).toBe('Start near the trench.');
		await page.getByRole('button', { name: 'Overview', exact: true }).tap();
		const summary = page.getByText('Start near the trench.', { exact: true });
		await expect(summary).toHaveCSS(selection, 'text');
	});
});

test('desktop keeps ordinary text selection', async ({ page }) => {
	await page.goto('/dashboard/strategy');
	await expect(page.getByRole('heading', { name: 'Strategy' })).toBeVisible();
	expect(
		await page.evaluate(() => matchMedia('(pointer: coarse)').matches),
	).toBe(false);
	await expect(page.locator('body')).toHaveCSS(
		await selectionProperty(page),
		/^(auto|text)$/,
	);
});
