import { Show, Switch, Match, createMemo, createSignal } from 'solid-js';
import { useLocation, useNavigate } from '@solidjs/router';
import { Loader2, AlertCircle, CheckCircle2 } from '@lucide/solid';
import { Button } from '$lib/components/ui/button';
import { Input } from '$lib/components/ui/input';
import { Label } from '$lib/components/ui/label';
import * as Alert from '$lib/components/ui/alert';
import { authClient, useSession } from '$lib/auth-client';
import { deliverApiKeyToEngine } from '$lib/utils/engine-link';
import AuthBrandedPanel from '$lib/components/AuthBrandedPanel';
import AuthMobileHeader from '$lib/components/AuthMobileHeader';
import AuthTopBar from '$lib/components/AuthTopBar';
import PageSEO from '$lib/components/PageSEO';
import { localizeHref } from '$lib/paraglide/runtime';
import * as m from '$lib/paraglide/messages';
import OtpStep from './_components/OtpStep';

/** Do not forward a sign-in redirect to arbitrary URLs or foreign origins. */
function safeReturnPath(search: string): string | null {
	const candidate = new URLSearchParams(search).get('redirectTo');
	if (candidate === '/connect') return candidate;
	if (candidate && /^\/connect\?code=[A-HJ-NP-Z2-9]{4}(?:-[A-HJ-NP-Z2-9]{4}){2}$/.test(candidate))
		return candidate;
	return candidate?.startsWith('/checkout?') && !candidate.startsWith('//') ? candidate : null;
}

export default function SignInPage() {
	const location = useLocation();
	const navigate = useNavigate();
	const session = useSession();
	const [email, setEmail] = createSignal('');
	const [password, setPassword] = createSignal('');
	const [otpCode, setOtpCode] = createSignal('');
	const [error, setError] = createSignal<string | null>(null);
	const [loading, setLoading] = createSignal(false);
	const [linkAttempted, setLinkAttempted] = createSignal(false);
	const [linkPending, setLinkPending] = createSignal(false);
	const [step, setStep] = createSignal<'credentials' | 'otp'>('credentials');

	const origin = createMemo(() => new URLSearchParams(location.search).get('origin'));
	const checkoutReturn = createMemo(() => safeReturnPath(location.search));
	const resetSuccess = createMemo(
		() => new URLSearchParams(location.search).get('reset') === 'success'
	);
	const desktop = () => origin() === 'ace-engine' || origin() === 'aceblocker';

	async function linkEngine() {
		if (linkAttempted()) return;
		setLinkAttempted(true);
		setLoading(true);
		setError(null);
		try {
			await deliverApiKeyToEngine();
			setLinkPending(true);
		} catch (cause) {
			console.error(cause);
			setError(m.auth_link_error());
			setLinkAttempted(false);
		} finally {
			setLoading(false);
		}
	}

	function finishSignIn() {
		setLoading(false);
		if (checkoutReturn()) navigate(checkoutReturn()!);
		else if (!desktop()) navigate(localizeHref('/'));
	}

	async function handleSignIn(event: Event) {
		event.preventDefault();
		if (loading()) return;
		setLoading(true);
		setError(null);
		try {
			await authClient.signIn.email(
				{ email: email(), password: password(), callbackURL: '/' },
				{
					onSuccess: async (ctx) => {
						if (ctx.data.twoFactorRedirect) {
							setStep('otp');
							setLoading(false);
							const result = await authClient.twoFactor.sendOtp();
							if (result.error)
								setError(result.error.message ?? m.auth_error_generic());
						} else finishSignIn();
					},
					onError: (ctx) => {
						setError(ctx.error.message);
						setLoading(false);
					}
				}
			);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : m.auth_error_generic());
			setLoading(false);
		}
	}

	async function handleVerifyOtp(event: Event) {
		event.preventDefault();
		if (loading()) return;
		setLoading(true);
		setError(null);
		try {
			await authClient.twoFactor.verifyOtp(
				{ code: otpCode() },
				{
					onSuccess: finishSignIn,
					onError: (ctx) => {
						setError(ctx.error.message);
						setLoading(false);
					}
				}
			);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : m.auth_error_generic());
			setLoading(false);
		}
	}

	function backToCredentials() {
		setStep('credentials');
		setError(null);
		setOtpCode('');
	}

	return (
		<>
			<PageSEO title={m.page_title_sign_in()} description={m.auth_sign_in_description()} />
			<div class="flex min-h-screen w-full bg-background text-foreground">
				<AuthBrandedPanel />
				<main
					id="main-content"
					class="relative flex w-full flex-col items-center justify-center px-5 py-8 sm:px-8 lg:w-1/2"
				>
					<AuthMobileHeader switchHref="/signup" switchLabel={m.auth_sign_up_button()} />
					<Show when={!origin()}>
						<AuthTopBar backLabel={m.auth_back_home()} />
					</Show>
					<div class="w-full max-w-md rounded-lg border border-border bg-card p-6 sm:p-8">
						<Switch>
							<Match when={linkPending()}>
								<div
									class="border-l-4 border-information bg-information/5 p-6"
									role="status"
								>
									<CheckCircle2
										class="size-6 text-information"
										aria-hidden="true"
									/>
									<h1 class="mt-4 font-display text-3xl font-semibold">
										{m.auth_link_pending_title()}
									</h1>
									<p class="mt-3 leading-relaxed text-muted-foreground">
										{m.auth_link_pending_description()}
									</p>
								</div>
							</Match>
							<Match when={!!session().data && desktop()}>
								<div
									class="border-l-4 border-information bg-information/5 p-6"
									role="status"
								>
									<h1 class="font-display text-3xl font-semibold">
										{m.device_link_title()}
									</h1>
									<p class="mt-3 text-sm leading-relaxed text-muted-foreground">
										{m.device_link_from_desktop()}
									</p>
									<a
										href={localizeHref('/connect')}
										class="mt-5 inline-flex min-h-11 items-center rounded-md bg-foreground px-4 font-medium text-background"
									>
										{m.device_link_title()}
									</a>
									<button
										type="button"
										disabled={loading()}
										onClick={() => {
											void linkEngine();
										}}
										class="mt-3 inline-flex min-h-11 items-center rounded-md border border-border px-4 text-sm font-medium hover:bg-accent disabled:opacity-50"
									>
										{m.pro_activation_open()}
									</button>
									<Show when={error()}>
										<p role="alert" class="mt-3 text-sm text-danger">
											{error()}
										</p>
									</Show>
								</div>
							</Match>
							<Match when={step() === 'credentials'}>
								<header class="mb-6">
									<p class="mb-2 font-mono text-xs text-signal-deep dark:text-signal">
										{m.auth_account_kicker()}
									</p>
									<h1 class="font-display text-3xl font-semibold sm:text-4xl">
										{m.auth_sign_in_title()}
									</h1>
									<p class="mt-2 text-sm text-muted-foreground">
										{m.auth_sign_in_description()}
									</p>
								</header>
								<Show when={error()}>
									<Alert.Root
										variant="destructive"
										class="mb-6 border-danger/40 bg-danger/10 text-foreground"
									>
										<AlertCircle
											class="size-4 text-danger"
											aria-hidden="true"
										/>
										<Alert.Title>{m.auth_error_title()}</Alert.Title>
										<Alert.Description>{error()}</Alert.Description>
									</Alert.Root>
								</Show>
								<Show when={linkAttempted() && !!error() && desktop()}>
									<button
										type="button"
										class="mb-6 inline-flex min-h-10 items-center rounded-md border border-border px-4 text-sm font-medium hover:bg-accent"
										onClick={() => {
											setLinkAttempted(false);
											void linkEngine();
										}}
									>
										{m.checkout_activation_retry()}
									</button>
								</Show>
								<Show when={resetSuccess()}>
									<Alert.Root class="mb-6 border-success/40 bg-success/10 text-foreground">
										<CheckCircle2
											class="size-4 text-success"
											aria-hidden="true"
										/>
										<Alert.Description>
											{m.auth_reset_success()}
										</Alert.Description>
									</Alert.Root>
								</Show>
								<form onSubmit={handleSignIn} class="space-y-5">
									<div class="space-y-2">
										<Label for="email">{m.auth_email_label()}</Label>
										<Input
											id="email"
											name="email"
											type="email"
											spellcheck={false}
											autocomplete="email"
											placeholder={m.auth_email_placeholder()}
											value={email()}
											onInput={(e) => setEmail(e.currentTarget.value)}
											required
											class="h-11 bg-card"
										/>
									</div>
									<div class="space-y-2">
										<div class="flex items-center justify-between gap-4">
											<Label for="password">{m.auth_password_label()}</Label>
											<a
												href={localizeHref('/forgot-password')}
												class="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground hover:underline"
											>
												{m.auth_forgot_password()}
											</a>
										</div>
										<Input
											id="password"
											name="password"
											type="password"
											autocomplete="current-password"
											placeholder="••••••••"
											value={password()}
											onInput={(e) => setPassword(e.currentTarget.value)}
											required
											class="h-11 bg-card"
										/>
									</div>
									<Button
										type="submit"
										class="h-12 w-full font-medium"
										disabled={loading()}
									>
										<Show when={loading()} fallback={m.auth_sign_in_button()}>
											<Loader2
												class="size-4 animate-spin"
												aria-hidden="true"
											/>
											{m.auth_signing_in()}
										</Show>
									</Button>
								</form>
								<p class="mt-6 border-t border-border pt-5 text-center text-sm text-muted-foreground">
									{m.auth_don_t_have_account()}
									<a
										href={localizeHref('/signup')}
										class="ml-1 inline-flex min-h-10 items-center font-medium text-foreground hover:underline"
									>
										{m.auth_sign_up_button()}
									</a>
								</p>
							</Match>
							<Match when={true}>
								<OtpStep
									code={otpCode()}
									onCodeChange={setOtpCode}
									error={error()}
									loading={loading()}
									onVerify={handleVerifyOtp}
									onBack={backToCredentials}
								/>
							</Match>
						</Switch>
					</div>
				</main>
			</div>
		</>
	);
}
