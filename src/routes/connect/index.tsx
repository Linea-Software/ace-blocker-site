import { createSignal, Show } from 'solid-js';
import { useLocation } from '@solidjs/router';
import { Title, Meta } from '@solidjs/meta';
import { ShieldCheck } from '@lucide/solid';
import { authClient } from '$lib/auth-client';
import { parseDesktopAuth, desktopCallback, TOKEN } from '$lib/utils/desktop-auth';
import * as m from '$lib/paraglide/messages.js';
import Navbar from '$lib/components/Navbar';
import { getNavbarPro } from '$lib/navbar-pro';
import MarketingFooter from '$lib/components/marketing/MarketingFooter';

export const route = { preload: () => void getNavbarPro() };

export default function ConnectPage() {
	const location = useLocation();
	const session = authClient.useSession();
	const params = () => parseDesktopAuth(new URLSearchParams(location.search));
	const [busy, setBusy] = createSignal(false);
	const [invalid, setInvalid] = createSignal(false);
	const signInReturn = () => (params() ? '/connect' + location.search : '/connect');

	async function approve() {
		const request = params();
		if (busy() || !request) return;
		setBusy(true);
		setInvalid(false);
		try {
			const response = await fetch('/api/desktop-auth/authorize', {
				method: 'POST',
				credentials: 'same-origin',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(request)
			});
			if (!response.ok) throw new Error('Authorization failed');
			const { callback } = await response.json();
			if (typeof callback !== 'string') throw new Error('Invalid callback');
			const url = new URL(callback);
			if (
				url.origin + url.pathname !== desktopCallback(request.port) ||
				url.username ||
				url.password ||
				url.hash ||
				url.searchParams.size !== 2 ||
				url.searchParams.get('state') !== request.state ||
				!TOKEN.test(url.searchParams.get('code') ?? '')
			)
				throw new Error('Invalid callback');
			// Top-level navigation, not a cross-origin fetch or custom protocol.
			window.location.assign(url.href);
		} catch {
			setInvalid(true);
			setBusy(false);
		}
	}
	return (
		<>
			<Title>{m.device_link_title()} — Ace Blocker</Title>
			<Meta name="robots" content="noindex, nofollow" />
			<Meta name="referrer" content="no-referrer" />
			<Navbar />
			<main id="main-content" class="border-b border-border">
				<div class="ace-shell max-w-xl py-14 lg:py-20">
					<div
						class="rounded-lg border border-border bg-card p-6 sm:p-8"
						data-testid="device-link-form"
					>
						<ShieldCheck class="size-10 text-signal-deep" aria-hidden="true" />
						<h1 class="mt-4 font-display text-3xl font-semibold">
							{m.device_link_title()}
						</h1>
						<Show
							when={params()}
							fallback={
								<p class="mt-4 text-muted-foreground">
									{m.device_link_from_desktop()}
								</p>
							}
						>
							<p class="mt-4 text-muted-foreground">{m.device_link_subtitle()}</p>
							<p class="mt-4 text-sm text-muted-foreground">
								{m.device_link_warning()}
							</p>
							<Show
								when={session()?.data?.user}
								fallback={
									<form action="/signin" method="get" class="mt-6">
										<input
											type="hidden"
											name="redirectTo"
											value={signInReturn()}
										/>
										<button
											type="submit"
											class="inline-flex min-h-12 items-center rounded-md bg-foreground px-5 font-semibold text-background"
										>
											{m.device_link_signin()}
										</button>
									</form>
								}
							>
								<p class="mt-5 font-semibold break-all">
									{session()?.data?.user.email}
								</p>
								<button
									type="button"
									disabled={busy()}
									onClick={() => void approve()}
									class="mt-5 inline-flex min-h-12 items-center rounded-md bg-foreground px-5 font-semibold text-background disabled:opacity-45"
								>
									{m.device_link_confirm()}
								</button>
								<Show when={invalid()}>
									<p role="alert" class="mt-3 text-sm text-danger">
										{m.device_link_error()}
									</p>
								</Show>
							</Show>
						</Show>
					</div>
				</div>
			</main>
			<MarketingFooter />
		</>
	);
}
