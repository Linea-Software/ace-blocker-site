import { For } from 'solid-js';
import {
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
							<strong>{pack.name()}</strong>
							<span class={styles.subtitle}>
								{pack.paired
									? m.demo_category_starter() + ' · ' + m.demo_category_extended()
									: m.site_pack_domains_curated()}
							</span>
						</span>
						<span class={styles.tiers}>
							<span class={styles['tier-pill']}>{m.site_pack_plan_free()}</span>
							{pack.paired ? (
								<span class={styles['tier-pill-pro']}>
									<LockKeyhole size={11} aria-hidden="true" />
									{m.site_pack_plan_pro()}
								</span>
							) : null}
						</span>
					</div>
				)}
			</For>
		</div>
	);
}
