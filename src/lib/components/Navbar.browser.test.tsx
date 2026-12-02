import { createRouter, memoryHistory } from '@solidjs/router';
import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as m from '$lib/paraglide/messages';
import Navbar from './Navbar';

const getNavbarPro = vi.hoisted(() => vi.fn(() => true));
vi.mock('$lib/navbar-pro', () => ({ getNavbarPro }));
vi.mock('$lib/auth-client', () => ({
	authClient: { useSession: () => () => ({ data: null }), signOut: async () => {} }
}));

let container: HTMLDivElement;
let dispose: (() => void) | undefined;
function mount(isPro?: boolean) {
	container = document.createElement('div');
	document.body.append(container);
	const Router = createRouter({
		routes: [{ path: '/', component: () => <Navbar isPro={isPro} /> }],
		history: memoryHistory('/')
	});
	dispose = render(() => <Router>{(props) => props.children}</Router>, container);
	flush();
}

afterEach(() => {
	dispose?.();
	container?.remove();
	getNavbarPro.mockClear();
});

describe('navbar entitlement data reuse', () => {
	it('does not fetch an entitlement already known to be Free', () => {
		mount(false);
		expect(getNavbarPro).not.toHaveBeenCalled();
		expect(container.textContent).toContain(m.account_get_pro());
	});

	it('does not fetch an entitlement already known to be Pro', () => {
		mount(true);
		expect(getNavbarPro).not.toHaveBeenCalled();
		expect(container.textContent).toContain(m.nav_pro_features());
	});

	it('looks up the entitlement when no page data is available', () => {
		mount();
		expect(getNavbarPro).toHaveBeenCalledTimes(1);
		expect(container.textContent).toContain(m.nav_pro_features());
	});
});
