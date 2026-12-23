import { For, Loading, Show, createMemo, createSignal } from 'solid-js';
import { useLocation, useNavigate } from '@solidjs/router';
import { Check, Cloud, ListChecks, LockKeyhole } from '@lucide/solid';
import Navbar from '$lib/components/Navbar';
import MarketingFooter from '$lib/components/marketing/MarketingFooter';
import ResistanceDemo from '$lib/components/marketing/ResistanceDemo';
import SitePackVisual from '$lib/components/marketing/SitePackVisual';
import PageSEO from '$lib/components/PageSEO';
import { authClient, useSession } from '$lib/auth-client';
import { apiClient } from '$lib/api-client';
import { linkEngine } from '$lib/utils';
import { localizeHref } from '$lib/paraglide/runtime';
import { loadPageData } from '../../page-data';
import * as m from '$lib/paraglide/messages';
import PricingSection, { type BillingCycle, type Pricing } from './_components/PricingSection';
import ProActivationPanel, { type ActivationStatus } from './_components/ProActivationPanel';

type GetProData = { pricing: Pricing; isPro: boolean };

const proBenefits = [
	m.pricing_all_packs,
	m.pricing_custom_packs,
	m.pricing_resistance,
	m.pricing_cloud_backup,
	m.pricing_network_blocks
];

/** The price and eligibility data come from the existing secure server loader. */
export default function GetProPage() {
	const location = useLocation();
	const navigate = useNavigate();
	const session = useSession();
	const response = createMemo(
		() => loadPageData(location.pathname, location.search) as Promise<GetProData>
	);
	const [billingCycle, setBillingCycle] = createSignal<BillingCycle>(
		new URLSearchParams(location.search).get('cycle') === 'monthly' ? 'monthly' : 'yearly'
	);
	const [linkStatus, setLinkStatus] = createSignal<ActivationStatus>('idle');
	const query = () => new URLSearchParams(location.search);

	async function handleLinkEngine() {
		if (linkStatus() === 'loading') return;
		setLinkStatus('loading');
		try {
			const createApiKey = async () => {
				const { data, error } = await apiClient.v1.account['api-key'].create.get();
				if (error) throw new Error((error.value as string) || 'Failed to create API key');
				if (!data) throw new Error('Failed to create API key');
				return data.apiKey;
			};
			setLinkStatus((await linkEngine(createApiKey)).status);
		} catch (error) {
			console.error('Desktop link failed', error);
			setLinkStatus('error');
		}
	}

	function handleUpgrade(data: GetProData) {
		const theme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
		const params = new URLSearchParams({
			cycle: billingCycle(),
			currency: data.pricing.currency,
			theme
		});
		const origin = query().get('origin');
		const enginePort = Number(query().get('engine_port')) || 0;
		if (origin) params.set('origin', origin);
		if (enginePort) params.set('engine_port', String(enginePort));

		const checkout = `${localizeHref('/checkout')}?${params}`;
		if (!session().data) {
			navigate(`${localizeHref('/signin')}?${new URLSearchParams({ redirectTo: checkout })}`);
			return;
		}
		navigate(checkout);
	}

	return (
		<>
			<PageSEO title={m.page_title_get_pro()} description={m.page_description_get_pro()} />
			<Loading
				fallback={
					<>
						<Navbar />
						<main id="main-content" class="ace-shell min-h-80 py-16" aria-busy="true">
							<p class="text-muted-foreground">{m.pricing_compare_title()}</p>
						</main>
					</>
				}
			>
				<Navbar isPro={response().isPro} />
				<main id="main-content">
					<section class="border-b border-border">
						<div class="ace-shell py-12 sm:py-16">
							<Show
								when={!response().isPro}
								fallback={
									<ProActivationPanel
										status={linkStatus()}
										onActivate={handleLinkEngine}
									/>
								}
							>
								<div class="grid gap-8 lg:grid-cols-[0.72fr_1.28fr] lg:items-end">
									<div>
										<p class="font-mono text-xs text-muted-foreground">
											{m.site_brand_name()} / {m.plan_pro_name()}
										</p>
										<h1 class="mt-4 font-display text-5xl leading-[0.92] font-semibold tracking-tight sm:text-6xl">
											{m.pro_title()}
										</h1>
									</div>
									<p class="max-w-2xl text-lg leading-relaxed text-muted-foreground lg:pb-1">
										{m.pricing_compare_description()}
									</p>
								</div>
							</Show>
						</div>
					</section>

					<Show
						when={!response().isPro}
						fallback={
							<section
								class="border-b border-border bg-background py-12 sm:py-16"
								aria-labelledby="pro-features-title"
							>
								<div class="ace-shell grid gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-start">
									<div class="max-w-lg">
										<p class="font-mono text-xs text-signal-deep dark:text-signal">
											{m.site_brand_name()} / {m.plan_pro_name()}
										</p>
										<h2
											id="pro-features-title"
											class="mt-3 font-display text-3xl font-semibold"
										>
											{m.nav_pro_features()}
										</h2>
										<p class="mt-3 leading-relaxed text-muted-foreground">
											{m.plan_pro_description()}
										</p>
									</div>
									<ul
										class="grid gap-x-6 sm:grid-cols-2"
										data-testid="active-pro-features"
									>
										<For each={proBenefits}>
											{(benefit) => (
												<li class="flex min-h-14 items-center gap-3 border-t border-border py-3 text-sm font-medium">
													<Check
														class="size-4 shrink-0 text-signal-deep dark:text-signal"
														aria-hidden="true"
													/>
													<span>{benefit()}</span>
												</li>
											)}
										</For>
									</ul>
								</div>
							</section>
						}
					>
						<section class="border-b border-border bg-background py-12 sm:py-16">
							<div class="ace-shell">
								<PricingSection
									pricing={response().pricing}
									billingCycle={billingCycle()}
									onCycleChange={setBillingCycle}
									onUpgrade={() => handleUpgrade(response())}
								/>
							</div>
						</section>
					</Show>

					<section class="border-b border-border bg-card py-14 sm:py-20">
						<div class="ace-shell grid gap-10 lg:grid-cols-[0.78fr_1.22fr] lg:items-center">
							<div>
								<p class="font-mono text-xs text-signal-deep dark:text-signal">
									{m.policy_resistance_label()} · {m.plan_pro_name()}
								</p>
								<h2 class="mt-3 font-display text-3xl font-semibold">
									{m.about_resistance_title()}
								</h2>
								<p class="mt-3 max-w-lg leading-relaxed text-muted-foreground">
									{m.pricing_resistance_description()}
								</p>
								<ul class="mt-6 divide-y divide-border border-y border-border text-sm">
									<li class="flex items-center gap-3 py-3 font-medium">
										<Check
											class="size-4 shrink-0 text-signal-deep dark:text-signal"
											aria-hidden="true"
										/>
										<span>{m.pro_resistance_delays()}</span>
									</li>
									<li class="flex items-center gap-3 py-3 font-medium">
										<Check
											class="size-4 shrink-0 text-signal-deep dark:text-signal"
											aria-hidden="true"
										/>
										<span>{m.pro_resistance_captcha()}</span>
									</li>
									<li class="flex items-center gap-3 py-3 font-medium">
										<Check
											class="size-4 shrink-0 text-signal-deep dark:text-signal"
											aria-hidden="true"
										/>
										<span>{m.pricing_resistance_lock()}</span>
									</li>
								</ul>
								<a
									href={localizeHref('/features/resistance')}
									class="mt-5 inline-block text-sm font-semibold underline underline-offset-4"
								>
									{m.feature_explore_resistance()}
								</a>
							</div>
							<div>
								<ResistanceDemo compact />
							</div>
						</div>
					</section>

					<section class="border-b border-border bg-background py-14 sm:py-20">
						<div class="ace-shell grid gap-12 lg:grid-cols-2 lg:items-start">
							<div class="flex flex-col">
								<p class="font-mono text-xs text-muted-foreground">
									{m.site_pack_scope()}
								</p>
								<h2 class="mt-3 font-display text-3xl font-semibold">
									{m.about_packs_title()}
								</h2>
								<p class="mt-3 max-w-lg leading-relaxed text-muted-foreground">
									{m.pricing_categories_description()}
								</p>
								<div class="mt-7">
									<SitePackVisual />
									<a
										href={localizeHref('/features/network-blocks')}
										class="mt-4 inline-block text-sm font-semibold underline underline-offset-4"
									>
										{m.feature_explore_blocks()}
									</a>
								</div>
							</div>
							<div class="flex flex-col">
								<p class="font-mono text-xs text-signal-deep dark:text-signal">
									{m.pro_infra_kicker()}
								</p>
								<h2 class="mt-3 font-display text-3xl font-semibold">
									{m.pro_infra_title()}
								</h2>
								<p class="mt-3 max-w-lg leading-relaxed text-muted-foreground">
									{m.pro_infra_description()}
								</p>
								<div class="mt-7 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
									<div class="flex items-start gap-4 p-5">
										<div class="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface-control text-foreground">
											<ListChecks class="size-4" aria-hidden="true" />
										</div>
										<div class="min-w-0 flex-1">
											<div class="flex items-center justify-between gap-2">
												<h3 class="font-display text-base font-semibold">
													{m.pro_infra_custom_lists_title()}
												</h3>
												<span class="rounded border border-signal-deep/45 bg-signal/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-signal-deep dark:border-signal/40 dark:text-signal">
													{m.plan_pro_name()}
												</span>
											</div>
											<p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">
												{m.pro_infra_custom_lists_body()}
											</p>
										</div>
									</div>
									<div class="flex items-start gap-4 p-5">
										<div class="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface-control text-foreground">
											<Cloud class="size-4" aria-hidden="true" />
										</div>
										<div class="min-w-0 flex-1">
											<div class="flex items-center justify-between gap-2">
												<h3 class="font-display text-base font-semibold">
													{m.pro_infra_backup_title()}
												</h3>
												<span class="rounded border border-signal-deep/45 bg-signal/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-signal-deep dark:border-signal/40 dark:text-signal">
													{m.plan_pro_name()}
												</span>
											</div>
											<p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">
												{m.pro_infra_backup_body()}
											</p>
										</div>
									</div>
									<div class="flex items-start gap-4 p-5">
										<div class="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface-control text-foreground">
											<LockKeyhole class="size-4" aria-hidden="true" />
										</div>
										<div class="min-w-0 flex-1">
											<div class="flex items-center justify-between gap-2">
												<h3 class="font-display text-base font-semibold">
													{m.pricing_resistance_lock()}
												</h3>
												<span class="rounded border border-signal-deep/45 bg-signal/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-signal-deep dark:border-signal/40 dark:text-signal">
													{m.plan_pro_name()}
												</span>
											</div>
											<p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">
												{m.pro_infra_lock_body()}
											</p>
										</div>
									</div>
								</div>
							</div>
						</div>
					</section>
				</main>
			</Loading>
			<MarketingFooter />
		</>
	);
}
