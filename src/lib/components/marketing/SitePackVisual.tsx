import { For } from 'solid-js';
import {
	ChevronRight,
	CircleDollarSign,
	EyeOff,
	LockKeyhole,
	MessageSquare,
	Play
} from '@lucide/solid';
import { Dynamic } from '@solidjs/web';
import * as m from '$lib/paraglide/messages';
import styles from './SitePackVisual.module.css';

const packs = [
	{ name: m.site_pack_social, icon: MessageSquare, paired: false },
	{ name: m.site_pack_high_risk, icon: EyeOff, paired: true },
	{ name: m.site_pack_betting, icon: CircleDollarSign, paired: true },
	{ name: m.site_pack_streaming, icon: Play, paired: true }
];

export default function SitePackVisual() {
	return (
		<div class={styles['pack-catalog']} aria-label={m.site_pack_visual_label()}>
			<For each={packs}>
				{(pack) => (
					<div class={styles['site-pack-row']}>
						<span class={styles['pack-icon']} aria-hidden="true">
							<Dynamic component={pack.icon} size={18} strokeWidth={1.75} />
						</span>
						<span class={styles.identity}>
							<span class={styles['identity-heading']}>
								<strong>{pack.name()}</strong>
								{!pack.paired ? (
									<span class={styles['tier-label']}>
										{m.site_pack_plan_free()}
									</span>
								) : null}
							</span>
							{pack.paired ? (
								<span class={styles.subtitle}>
									{m.site_pack_plan_free()} · {m.demo_category_starter()}
								</span>
							) : null}
						</span>
						<span class={styles.coverage}>
							<span>{m.site_pack_domains_curated()}</span>
							{pack.paired ? (
								<span class={styles['coverage-pro']}>
									<LockKeyhole size={12} aria-hidden="true" />
									{m.demo_category_extended()} · {m.site_pack_plan_pro()}
								</span>
							) : null}
						</span>
						<ChevronRight class={styles.chevron} size={16} aria-hidden="true" />
					</div>
				)}
			</For>
		</div>
	);
}
