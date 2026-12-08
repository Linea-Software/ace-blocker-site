import { expect, test } from '@playwright/test';

const state = 'A'.repeat(43);
const challenge = 'B'.repeat(43);
const query = '?state=' + state + '&challenge=' + challenge + '&port=43210';
test.describe('Native browser authorization', () => {
	test('requires a verified browser session and disallows cross-origin requests', async ({
		request
	}) => {
		const base = process.env.ACE_E2E_BASE_URL!;
		const data = { state, challenge, port: 43210 };
		expect(
			(
				await request.post('/api/desktop-auth/authorize', {
					data,
					headers: { origin: base }
				})
			).status()
		).toBe(401);
		expect(
			(
				await request.post('/api/desktop-auth/authorize', {
					data,
					headers: { origin: 'https://evil.test' }
				})
			).status()
		).toBe(403);
		expect(
			(
				await request.post('/api/desktop-auth/exchange', {
					data: { code: 'wrong', verifier: 'wrong', port: 43210 }
				})
			).status()
		).toBe(400);
		expect(
			(
				await request.post('/api/desktop-auth/exchange', {
					data,
					headers: { origin: base }
				})
			).status()
		).toBe(403);
	});
	test('does not request manual codes', async ({ page }) => {
		for (const width of [390, 1366]) {
			await page.setViewportSize({ width, height: 850 });
			await page.goto('/connect', { waitUntil: 'networkidle' });
			await expect(page.getByRole('heading', { name: 'Connect Ace Blocker' })).toBeVisible();
			await expect(page.getByText(/Open Ace Blocker → Settings/)).toBeVisible();
			await expect(page.locator('#device-code')).toHaveCount(0);
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth)
			).toBeLessThanOrEqual(width);
		}
	});
	test('preserves the authorization request through sign-in without approving it', async ({
		page
	}) => {
		const approvals: string[] = [];
		page.on('request', (request) => {
			if (request.url().includes('/api/desktop-auth/authorize'))
				approvals.push(request.url());
		});
		await page.goto('/connect' + query, { waitUntil: 'networkidle' });
		await expect(page.locator('input[name="redirectTo"]')).toHaveValue('/connect' + query);
		await page.getByRole('button', { name: 'Sign in to authorize' }).click();
		await expect(page).toHaveURL(/\/signin\?/);
		expect(new URL(page.url()).searchParams.get('redirectTo')).toBe('/connect' + query);
		expect(approvals).toHaveLength(0);
	});
	test('rejects arbitrary callback URLs and old device code input', async ({ page }) => {
		await page.goto('/connect?code=ABCD-EFGH-JKLM&redirect_uri=https://evil.test', {
			waitUntil: 'networkidle'
		});
		await expect(page.getByRole('button', { name: 'Sign in to authorize' })).toHaveCount(0);
	});
});
