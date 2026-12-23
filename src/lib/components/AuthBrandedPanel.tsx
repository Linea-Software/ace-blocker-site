import { Cloud, Monitor, ShieldCheck } from '@lucide/solid';
import * as m from '$lib/paraglide/messages.js';
import darkLockup from '$lib/assets/logo/ace-lockup-dark-no-tagline-transparent.svg';

export default function AuthBrandedPanel() {
	return (
		<aside class="relative hidden w-1/2 flex-col justify-between overflow-hidden border-r border-white/15 bg-ink p-8 text-paper lg:flex xl:p-10">
			<div
				aria-hidden="true"
				class="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgb(255_255_255/0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.03)_1px,transparent_1px)] bg-[size:32px_32px]"
			/>
			<a href="/" class="relative z-10 inline-flex items-center">
				<img src={darkLockup} alt={m.site_brand_name()} class="h-11 w-auto" />
			</a>
			<div class="relative z-10 my-auto max-w-xl py-6">
				<div class="mb-5 flex items-center gap-3">
					<span class="h-1 w-10 bg-signal" aria-hidden="true" />
					<span class="font-mono text-xs tracking-wider text-signal uppercase">
						{m.auth_panel_kicker()}
					</span>
				</div>
				<p class="font-display text-4xl leading-[0.95] font-semibold tracking-tight xl:text-5xl">
					{m.auth_reclaim_focus_title()}
				</p>
				<p class="mt-4 max-w-md text-base leading-relaxed text-paper/65">
					{m.auth_reclaim_focus_subtitle()}
				</p>
				<div class="mt-8 overflow-hidden rounded-md border border-l-4 border-white/15 border-l-signal bg-graphite">
					<div class="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3">
						<p class="font-display text-sm font-semibold">{m.auth_account_kicker()}</p>
						<span class="font-mono text-xs text-signal">
							{m.auth_panel_account_badge()}
						</span>
					</div>
					<ul class="divide-y divide-white/10">
						<li class="flex items-start gap-3.5 px-4 py-3.5">
							<Monitor
								class="mt-0.5 size-4 shrink-0 text-signal"
								aria-hidden="true"
							/>
							<div class="min-w-0 flex-1">
								<div class="flex items-center justify-between gap-2">
									<p class="text-sm font-medium text-paper">
										{m.auth_panel_link_title()}
									</p>
									<span class="font-mono text-[11px] text-paper/50">PKCE</span>
								</div>
								<p class="mt-0.5 text-xs leading-relaxed text-paper/60">
									{m.auth_panel_link_body()}
								</p>
							</div>
						</li>
						<li class="flex items-start gap-3.5 px-4 py-3.5">
							<Cloud class="mt-0.5 size-4 shrink-0 text-signal" aria-hidden="true" />
							<div class="min-w-0 flex-1">
								<div class="flex items-center justify-between gap-2">
									<p class="text-sm font-medium text-paper">
										{m.auth_panel_backup_title()}
									</p>
									<span class="font-mono text-[11px] text-paper/50">
										AES-256-GCM
									</span>
								</div>
								<p class="mt-0.5 text-xs leading-relaxed text-paper/60">
									{m.auth_panel_backup_body()}
								</p>
							</div>
						</li>
						<li class="flex items-start gap-3.5 px-4 py-3.5">
							<ShieldCheck
								class="mt-0.5 size-4 shrink-0 text-signal"
								aria-hidden="true"
							/>
							<div class="min-w-0 flex-1">
								<div class="flex items-center justify-between gap-2">
									<p class="text-sm font-medium text-paper">
										{m.auth_panel_pro_title()}
									</p>
									<span class="font-mono text-[11px] text-signal">PRO</span>
								</div>
								<p class="mt-0.5 text-xs leading-relaxed text-paper/60">
									{m.auth_panel_pro_body()}
								</p>
							</div>
						</li>
					</ul>
				</div>
			</div>
			<p class="relative z-10 text-xs text-paper/50">
				&copy; {new Date().getFullYear()} {m.footer_rights_suffix()}
			</p>
		</aside>
	);
}
