import { createEffect, createSignal, Show } from 'solid-js';
import { useNavigate } from '@solidjs/router';
import { Meta, Title } from '@solidjs/meta';
import { Mail } from '@lucide/solid';
import { authClient } from '$lib/auth-client';
import { localizeHref } from '$lib/paraglide/runtime';
import * as m from '$lib/paraglide/messages.js';
import AuthBrandedPanel from '$lib/components/AuthBrandedPanel';
import AuthMobileHeader from '$lib/components/AuthMobileHeader';
import AuthTopBar from '$lib/components/AuthTopBar';
import SignUpForm from './_components/SignUpForm';

export default function SignUpPage() {
	const navigate = useNavigate();
	const session = authClient.useSession();
	const [isSubmitted, setIsSubmitted] = createSignal(false);
	const [submittedEmail, setSubmittedEmail] = createSignal('');
	createEffect(
		() => Boolean(session()?.data),
		(ready) => {
			if (ready) navigate(localizeHref('/'));
		}
	);
	return (
		<>
			<Title>{m.page_title_sign_up()}</Title>
			<Meta name="description" content={m.auth_sign_up_description()} />
			<Meta property="og:title" content={m.page_title_sign_up()} />
			<Meta property="og:description" content={m.auth_sign_up_description()} />
			<Meta name="twitter:title" content={m.page_title_sign_up()} />
			<Meta name="twitter:description" content={m.auth_sign_up_description()} />
			<div class="flex min-h-screen w-full bg-background text-foreground">
				<AuthBrandedPanel />
				<main class="relative flex w-full flex-col items-center justify-center px-5 py-8 sm:px-8 lg:w-1/2">
					<AuthMobileHeader switchHref="/signin" switchLabel={m.auth_sign_in_button()} />
					<AuthTopBar backLabel={m.auth_back_home()} />
					<div class="w-full max-w-md">
						<Show
							when={!isSubmitted()}
							fallback={
								<div class="border-l-4 border-information pl-5">
									<div class="flex size-11 items-center justify-center rounded-md border border-information/35 bg-information/10 text-information">
										<Mail class="size-5" aria-hidden="true" />
									</div>
									<h1 class="mt-6 font-display text-4xl font-semibold">
										{m.auth_check_email_title()}
									</h1>
									<p class="mt-3 leading-relaxed text-muted-foreground">
										{m.auth_check_email_description({
											email: submittedEmail()
										})}
									</p>
									<a
										href="/signin"
										class="mt-8 inline-flex min-h-11 items-center rounded-md border border-border bg-card px-4 text-sm font-medium hover:bg-accent"
									>
										{m.auth_back_sign_in()}
									</a>
								</div>
							}
						>
							<SignUpForm
								onSubmitted={(email) => {
									setSubmittedEmail(email);
									setIsSubmitted(true);
								}}
							/>
						</Show>
					</div>
				</main>
			</div>
		</>
	);
}
