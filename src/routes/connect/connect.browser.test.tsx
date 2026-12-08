import { render } from '@solidjs/web';
import { createRouter, memoryHistory } from '@solidjs/router';
import { flush } from 'solid-js';
import { page } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as m from '$lib/paraglide/messages.js';
import ConnectPage from './index';

vi.mock('$lib/auth-client', () => ({
	authClient: {
		useSession: () => () => ({
			data: { user: { id: 'fixture-user', email: 'fixture@example.test' } }
		})
	}
}));
vi.mock('$lib/components/Navbar', () => ({ default: () => null }));
vi.mock('$lib/components/marketing/MarketingFooter', () => ({ default: () => null }));

let container: HTMLDivElement | undefined;
let dispose: (() => void) | undefined;
const state = 'A'.repeat(43);
const challenge = 'B'.repeat(43);
const search = '?state=' + state + '&challenge=' + challenge + '&port=43210';
function mount(query = '') {
	container = document.createElement('div');
	document.body.append(container);
	const Router = createRouter({
		routes: [{ path: '/connect', component: ConnectPage }],
		history: memoryHistory('/connect' + query)
	});
	dispose = render(() => <Router>{(props) => props.children}</Router>, container);
	flush();
}
afterEach(() => {
	dispose?.();
	container?.remove();
	container = undefined;
	dispose = undefined;
	vi.restoreAllMocks();
});

describe('desktop browser authorization', () => {
	it('does not accept manual codes or arbitrary redirect URLs', async () => {
		mount('?code=ABCD-EFGH-JKLM&redirect_uri=https://evil.test');
		await expect.element(page.getByText(m.device_link_from_desktop())).toBeVisible();
		await expect
			.element(page.getByRole('button', { name: m.device_link_confirm() }))
			.not.toBeInTheDocument();
		expect(container?.querySelector('input')).toBeNull();
	});
	it('requires an explicit click, shows the account, and rejects an invalid callback', async () => {
		const sent = vi
			.spyOn(window, 'fetch')
			.mockResolvedValue(
				new Response(JSON.stringify({ callback: 'https://evil.test/auth/callback' }), {
					status: 200
				})
			);
		mount(search);
		await expect.element(page.getByText('fixture@example.test')).toBeVisible();
		expect(container?.querySelector('input')).toBeNull();
		expect(sent).not.toHaveBeenCalled();
		await page.getByRole('button', { name: m.device_link_confirm() }).click();
		flush();
		await expect.element(page.getByRole('alert')).toHaveTextContent(m.device_link_error());
		expect(sent).toHaveBeenCalledTimes(1);
		expect(sent).toHaveBeenCalledWith(
			'/api/desktop-auth/authorize',
			expect.objectContaining({
				method: 'POST',
				credentials: 'same-origin',
				body: JSON.stringify({ state, challenge, port: 43210 })
			})
		);
	});
});
