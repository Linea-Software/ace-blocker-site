import { render } from '@solidjs/web';
import { page } from 'vitest/browser';
import { afterEach, describe, expect, it } from 'vitest';
import * as m from '$lib/paraglide/messages';
import ProActivationPanel from './ProActivationPanel';

let container: HTMLDivElement | undefined;
let dispose: (() => void) | undefined;

afterEach(() => {
	dispose?.();
	container?.remove();
});

describe('Pro desktop activation', () => {
	it('explains native browser authorization without legacy actions or claiming desktop activation', async () => {
		container = document.createElement('div');
		document.body.append(container);
		dispose = render(() => <ProActivationPanel />, container);
		await expect.element(page.getByText(m.pro_activation_web_active())).toBeVisible();
		await expect.element(page.getByText(m.pro_activation_status_idle())).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: m.device_link_title() }))
			.toHaveAttribute('href', '/connect');
		expect(container.querySelector('button')).toBeNull();
	});
});
