import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { page } from 'vitest/browser';
import { afterEach, describe, expect, it } from 'vitest';
import * as m from '$lib/paraglide/messages';
import NetworkBlockDemo from './NetworkBlockDemo';

let container: HTMLDivElement | undefined;
let dispose: (() => void) | undefined;

afterEach(() => {
	dispose?.();
	container?.remove();
	container = undefined;
	dispose = undefined;
});

describe('Solid 2 Network Blocks marketing walkthrough', () => {
	it('starts without autoplay and keeps the Next action disabled until a target is selected', async () => {
		container = document.createElement('div');
		document.body.append(container);
		dispose = render(() => <NetworkBlockDemo />, container);
		const demo = page.getByTestId('network-demo');
		await expect.element(demo).toHaveAttribute('data-demo-ready', 'true');
		const next = demo.getByRole('button', { name: m.demo_next() }).first();
		await expect.element(next).toBeDisabled();
		await expect.element(demo.getByRole('button', { name: m.demo_play() })).toBeVisible();
		const social = demo.getByRole('checkbox', { name: m.site_pack_social() });
		await social.click();
		flush();
		await expect.element(next).toBeEnabled();
		await next.click();
		flush();
		await expect
			.element(demo.getByRole('heading', { name: m.demo_schedule_heading() }))
			.toBeVisible();
		await expect.element(demo.getByRole('button', { name: m.demo_play() })).toBeVisible();
	});
	it('uses the desktop card hierarchy and keeps compact actions local and functional', async () => {
		container = document.createElement('div');
		document.body.append(container);
		dispose = render(() => <NetworkBlockDemo compact />, container);
		const demo = page.getByTestId('network-demo');
		await expect.element(demo).toHaveAttribute('data-demo-ready', 'true');
		await expect.element(demo.getByText(m.demo_enabled(), { exact: true })).toBeVisible();
		const enabled = demo.getByRole('switch', { name: m.demo_enabled_label() });
		await enabled.click();
		flush();
		await expect.element(demo.getByText(m.demo_disabled(), { exact: true })).toBeVisible();
		await enabled.click();
		flush();
		await expect.element(demo.getByText(m.demo_enabled(), { exact: true })).toBeVisible();
		const more = demo.getByRole('button', { name: m.demo_more_options() });
		await more.click();
		flush();
		await expect.element(demo.getByRole('button', { name: m.policy_delete() })).toBeEnabled();
		await more.click();
		await demo.getByRole('button', { name: m.demo_protect_action(), exact: true }).click();
		flush();
		await expect.element(enabled).toBeEnabled();
		await demo.getByRole('button', { name: m.demo_lock_continue() }).click();
		flush();
		await demo.getByRole('button', { name: m.demo_lock_apply() }).click();
		flush();
		await expect.element(enabled).toBeDisabled();
		await expect
			.element(demo.getByRole('button', { name: m.demo_review_protection() }))
			.toBeVisible();
		await more.click();
		flush();
		await expect.element(demo.getByRole('button', { name: m.policy_delete() })).toBeDisabled();
	});
});
