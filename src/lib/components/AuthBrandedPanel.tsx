import { For } from 'solid-js';
import { LockKeyhole } from '@lucide/solid';
import * as m from '$lib/paraglide/messages.js';
import darkLockup from '$lib/assets/logo/ace-lockup-dark-no-tagline-transparent.svg';

const weekDays = [
	{ label: 'M', active: true },
	{ label: 'T', active: true },
	{ label: 'W', active: true },
	{ label: 'T', active: true },
	{ label: 'F', active: true },
	{ label: 'S', active: false },
	{ label: 'S', active: false }
];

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
						<div class="flex items-center gap-2.5">
							<LockKeyhole class="size-4 text-signal" aria-hidden="true" />
							<p class="font-display text-sm font-semibold">
								{m.auth_panel_policy_name()}
							</p>
						</div>
						<span class="inline-flex items-center gap-1.5 font-mono text-xs text-signal">
							<span class="size-1.5 rounded-full bg-signal" aria-hidden="true" />
							{m.auth_panel_enforcing()}
						</span>
					</div>
					<div class="border-b border-white/10 px-4 py-3">
						<div class="grid grid-cols-7 gap-1.5" aria-hidden="true">
							<For each={weekDays}>
								{(day) => (
									<div class="flex flex-col items-center gap-1.5">
										<span
											class={
												'font-mono text-[10px] ' +
												(day.active ? 'text-paper/80' : 'text-paper/35')
											}
										>
											{day.label}
										</span>
										<span
											class={
												'h-1.5 w-full rounded-[2px] ' +
												(day.active ? 'bg-signal/85' : 'bg-white/10')
											}
										/>
									</div>
								)}
							</For>
						</div>
					</div>
					<div class="grid grid-cols-2 divide-x divide-white/10">
						<div class="px-4 py-3">
							<p class="text-xs text-paper/50">{m.policy_schedule_label()}</p>
							<p class="mt-1 font-mono text-sm">{m.policy_schedule_time()}</p>
						</div>
						<div class="px-4 py-3">
							<p class="text-xs text-paper/50">{m.policy_lock_until_label()}</p>
							<p class="mt-1 font-mono text-sm text-signal">
								{m.policy_lock_until()}
							</p>
						</div>
					</div>
				</div>
				<p class="mt-4 font-mono text-xs text-paper/50">{m.auth_panel_meta()}</p>
			</div>
			<p class="relative z-10 text-xs text-paper/50">
				&copy; {new Date().getFullYear()} {m.footer_rights_suffix()}
			</p>
		</aside>
	);
}
