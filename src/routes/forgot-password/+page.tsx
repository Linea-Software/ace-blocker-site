import { Show, createSignal } from 'solid-js';
import { useNavigate } from '@solidjs/router';
import { Loader2, AlertCircle, ArrowLeft, Mail, Key, Lock } from '@lucide/solid';
import { authClient } from '$lib/auth-client';
import { Button } from '$lib/components/ui/button';
import { Input } from '$lib/components/ui/input';
import { Label } from '$lib/components/ui/label';
import * as Alert from '$lib/components/ui/alert';
import AuthBrandedPanel from '$lib/components/AuthBrandedPanel';
import AuthMobileHeader from '$lib/components/AuthMobileHeader';
import AuthTopBar from '$lib/components/AuthTopBar';
import PageSEO from '$lib/components/PageSEO';
import { localizeHref } from '$lib/paraglide/runtime';
import * as m from '$lib/paraglide/messages';

export default function ForgotPasswordPage() {
	const navigate = useNavigate();
	const [email, setEmail] = createSignal('');
	const [otp, setOtp] = createSignal('');
	const [newPassword, setNewPassword] = createSignal('');
	const [confirmPassword, setConfirmPassword] = createSignal('');
	const [error, setError] = createSignal<string | null>(null);
	const [loading, setLoading] = createSignal(false);
	const [step, setStep] = createSignal<'email' | 'reset'>('email');

	async function handleRequestReset(event: Event) {
		event.preventDefault();
		if (loading()) return;
		setLoading(true);
		setError(null);
		try {
			const { error: resultError } = await authClient.emailOtp.requestPasswordReset({
				email: email()
			});
			if (resultError) setError(resultError.message || m.auth_reset_send_error());
			else setStep('reset');
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : m.auth_reset_send_error());
		} finally {
			setLoading(false);
		}
	}

	async function handleResetPassword(event: Event) {
		event.preventDefault();
		if (loading()) return;
		if (newPassword() !== confirmPassword()) {
			setError(m.auth_passwords_do_not_match());
			return;
		}
		if (newPassword().length < 8) {
			setError(m.auth_password_min_length());
			return;
		}
		setLoading(true);
		setError(null);
		try {
			const { error: resultError } = await authClient.emailOtp.resetPassword({
				email: email(),
				otp: otp(),
				password: newPassword()
			});
			if (resultError) setError(resultError.message || m.auth_reset_failed());
			else navigate(`${localizeHref('/signin')}?reset=success`);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : m.auth_reset_failed());
		} finally {
			setLoading(false);
		}
	}

	function backToEmail() {
		setStep('email');
		setError(null);
		setOtp('');
		setNewPassword('');
		setConfirmPassword('');
	}

	const alertError = () => (
		<Show when={error()}>
			<Alert.Root
				variant="destructive"
				class="mb-6 border-danger/40 bg-danger/10 text-foreground"
			>
				<AlertCircle class="size-4 text-danger" aria-hidden="true" />
				<Alert.Title>{m.auth_error_generic()}</Alert.Title>
				<Alert.Description>{error()}</Alert.Description>
			</Alert.Root>
		</Show>
	);

	return (
		<>
			<PageSEO
				title={m.page_title_forgot_password()}
				description={m.page_description_forgot_password()}
			/>
			<div class="flex min-h-screen w-full bg-background text-foreground">
				<AuthBrandedPanel />
				<main
					id="main-content"
					class="relative flex w-full flex-col items-center justify-center px-5 py-8 sm:px-8 lg:w-1/2"
				>
					<AuthMobileHeader switchHref="/signin" switchLabel={m.auth_sign_in_button()} />
					<AuthTopBar backHref="/signin" backLabel={m.auth_back_sign_in()} />
					<div class="w-full max-w-md">
						<Show
							when={step() === 'email'}
							fallback={
								<>
									<header class="mb-8">
										<h1 class="font-display text-4xl font-semibold">
											{m.auth_set_new_password_title()}
										</h1>
										<p class="mt-2 text-muted-foreground">
											{m.auth_set_new_password_description({
												email: email()
											})}
										</p>
									</header>
									{alertError()}
									<form onSubmit={handleResetPassword} class="space-y-5">
										<div class="space-y-2">
											<Label for="otp">
												{m.auth_verification_code_label()}
											</Label>
											<div class="relative">
												<Input
													id="otp"
													name="otp"
													type="text"
													spellcheck={false}
													inputmode="numeric"
													autocomplete="one-time-code"
													placeholder="000000"
													pattern="\d*"
													minlength={6}
													maxlength={6}
													value={otp()}
													onInput={(e) => setOtp(e.currentTarget.value)}
													required
													class="h-14 bg-card pl-11 text-center font-mono text-2xl tracking-[0.35em]"
												/>
												<Key
													class="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
													aria-hidden="true"
												/>
											</div>
										</div>
										<div class="space-y-2">
											<Label for="new-password">
												{m.auth_new_password_label()}
											</Label>
											<div class="relative">
												<Input
													id="new-password"
													name="newPassword"
													type="password"
													autocomplete="new-password"
													placeholder="••••••••"
													value={newPassword()}
													onInput={(e) =>
														setNewPassword(e.currentTarget.value)
													}
													required
													minlength={8}
													class="h-11 bg-card pl-10"
												/>
												<Lock
													class="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
													aria-hidden="true"
												/>
											</div>
										</div>
										<div class="space-y-2">
											<Label for="confirm-password">
												{m.auth_confirm_password_label()}
											</Label>
											<div class="relative">
												<Input
													id="confirm-password"
													name="confirmPassword"
													type="password"
													autocomplete="new-password"
													placeholder="••••••••"
													value={confirmPassword()}
													onInput={(e) =>
														setConfirmPassword(e.currentTarget.value)
													}
													required
													minlength={8}
													class="h-11 bg-card pl-10"
												/>
												<Lock
													class="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
													aria-hidden="true"
												/>
											</div>
										</div>
										<Button
											type="submit"
											class="h-12 w-full font-medium"
											disabled={loading()}
										>
											<Show when={loading()} fallback={m.auth_reset_button()}>
												<Loader2
													class="size-4 animate-spin"
													aria-hidden="true"
												/>
												{m.auth_resetting()}
											</Show>
										</Button>
										<Button
											type="button"
											variant="ghost"
											class="w-full text-muted-foreground"
											onClick={backToEmail}
										>
											<ArrowLeft class="size-4" aria-hidden="true" />
											{m.auth_back_email()}
										</Button>
									</form>
								</>
							}
						>
							<header class="mb-8">
								<h1 class="font-display text-4xl font-semibold">
									{m.auth_reset_title()}
								</h1>
								<p class="mt-2 text-muted-foreground">
									{m.auth_reset_description()}
								</p>
							</header>
							{alertError()}
							<form onSubmit={handleRequestReset} class="space-y-5">
								<div class="space-y-2">
									<Label for="email">{m.auth_email_label()}</Label>
									<div class="relative">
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
											class="h-11 bg-card pl-10"
										/>
										<Mail
											class="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
											aria-hidden="true"
										/>
									</div>
								</div>
								<Button
									type="submit"
									class="h-12 w-full font-medium"
									disabled={loading()}
								>
									<Show when={loading()} fallback={m.auth_send_code()}>
										<Loader2 class="size-4 animate-spin" aria-hidden="true" />
										{m.auth_sending_code()}
									</Show>
								</Button>
							</form>
						</Show>
					</div>
				</main>
			</div>
		</>
	);
}
