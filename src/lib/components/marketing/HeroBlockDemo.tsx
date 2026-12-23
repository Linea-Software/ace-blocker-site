import { createSignal, onSettled, For } from 'solid-js';
import {
	ArrowLeft,
	ArrowRight,
	Clock,
	EllipsisVertical,
	FileX,
	Globe,
	LockKeyhole,
	Minus,
	Pause,
	Plus,
	Play,
	ShieldBan,
	ShieldCheck,
	RotateCw,
	Search,
	SlidersHorizontal,
	Square,
	X
} from '@lucide/solid';
import * as m from '$lib/paraglide/messages';
import styles from './HeroBlockDemo.module.css';

const domain = 'instagram.com';
const durations = [1500, 1200, 2800] as const;
type Phase = 0 | 1 | 2;
const steps = [m.demo_hero_rule, m.demo_hero_attempt, m.demo_hero_blocked];
const captions = [
	m.demo_hero_rule_caption,
	() => m.demo_hero_attempt_caption({ domain }),
	m.demo_hero_blocked_caption
];

/** Local illustration only: no URL is opened and no blocking settings are changed. */
export default function HeroBlockDemo() {
	const [phase, setPhase] = createSignal<Phase>(2);
	const [playing, setPlaying] = createSignal(false);
	const [ready, setReady] = createSignal(false);
	let root!: HTMLElement;
	let current: Phase = 2;
	let running = false;
	let visible = true;
	let timer: ReturnType<typeof setTimeout> | undefined;
	function clearTimer() {
		if (timer !== undefined) clearTimeout(timer);
		timer = undefined;
	}
	function select(next: Phase) {
		current = next;
		setPhase(next);
	}
	function schedule() {
		clearTimer();
		if (!running || !visible || document.hidden) return;
		timer = setTimeout(() => {
			select(((current + 1) % 3) as Phase);
			schedule();
		}, durations[current]);
	}
	function pause() {
		running = false;
		setPlaying(false);
		clearTimer();
	}
	function play() {
		running = true;
		setPlaying(true);
		select(0);
		schedule();
	}
	onSettled(() => {
		const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
		const onMotion = () => {
			if (motion.matches) {
				pause();
				select(2);
			}
		};
		const observer =
			typeof IntersectionObserver !== 'undefined'
				? new IntersectionObserver(([entry]) => {
						visible = entry.isIntersecting;
						schedule();
					})
				: undefined;
		observer?.observe(root);
		document.addEventListener('visibilitychange', schedule);
		motion.addEventListener('change', onMotion);
		setReady(true);
		if (!motion.matches) play();
		return () => {
			clearTimer();
			observer?.disconnect();
			document.removeEventListener('visibilitychange', schedule);
			motion.removeEventListener('change', onMotion);
		};
	});

	return (
		<section
			ref={root}
			class={styles.demo}
			data-testid="hero-block-demo"
			data-phase={phase()}
			data-playing={playing() ? 'true' : 'false'}
			data-demo-ready={ready() ? 'true' : 'false'}
			aria-label={m.demo_hero_summary()}
		>
			<div class={styles.header}>
				<span class={styles.kicker}>{m.policy_type()}</span>
				<span class={styles.example}>{m.demo_hero_example()}</span>
			</div>
			<div class={styles.scene}>
				<div class={styles.rule} data-current={phase() === 0 ? 'true' : 'false'}>
					<div class={styles.ruleTop}>
						<span class={styles.ruleIdentity}>
							<span class={styles.ruleIcon}>
								<ShieldBan size={18} strokeWidth={1.85} aria-hidden="true" />
							</span>
							<span class={styles.ruleKind}>{m.demo_hero_block_rule()}</span>
						</span>
						<span class={styles.active}>
							<span aria-hidden="true" />
							{m.demo_enabled()}
						</span>
					</div>
					<div class={styles.ruleBody}>
						<span class={styles.label}>{m.policy_target_label()}</span>
						<strong class={styles.domain}>{domain}</strong>
						<span class={styles.category}>{m.site_pack_social()}</span>
					</div>
					<div class={styles.ruleFooter}>
						<span>
							<Clock size={13} aria-hidden="true" />
							{m.demo_always()}
						</span>
						<span>
							<LockKeyhole size={13} aria-hidden="true" />
							{m.demo_hero_protected()}
						</span>
					</div>
				</div>
				<div class={styles.connector} aria-hidden="true">
					{phase() === 2 ? (
						<ShieldBan size={19} strokeWidth={1.9} />
					) : (
						<ArrowRight size={22} strokeWidth={1.8} />
					)}
				</div>
				<div class={styles.browser} data-current={phase() === 1 ? 'true' : 'false'}>
					<div class={styles.chrome} data-testid="hero-browser-chrome">
						<div class={styles.tabBar}>
							<div class={styles.tab}>
								<Globe size={14} aria-hidden="true" />
								<span>{phase() === 0 ? m.demo_hero_new_tab() : domain}</span>
								<X size={13} aria-hidden="true" />
							</div>
							<Plus class={styles.newTab} size={16} aria-hidden="true" />
							<div class={styles.windowControls} aria-hidden="true">
								<Minus size={14} />
								<Square size={11} />
								<X size={15} />
							</div>
						</div>
						<div class={styles.toolbar}>
							<div class={styles.navigation} aria-hidden="true">
								<ArrowLeft size={17} />
								<ArrowRight class={styles.forward} size={17} />
								<RotateCw size={15} />
							</div>
							<div
								class={styles.address}
								role="group"
								aria-label={m.demo_browser_address()}
								data-testid="hero-browser-address"
							>
								{phase() === 0 ? (
									<Search size={14} aria-hidden="true" />
								) : (
									<SlidersHorizontal size={14} aria-hidden="true" />
								)}
								{phase() === 0 ? (
									<span class={styles.placeholder}>
										{m.demo_browser_address_hint()}
									</span>
								) : (
									<span class={styles.url}>
										<span class={styles.protocol}>https://</span>
										{domain}
									</span>
								)}
							</div>
							<EllipsisVertical
								class={styles.browserMenu}
								size={18}
								aria-hidden="true"
							/>
						</div>
						<div class={styles.loadTrack} aria-hidden="true">
							<span />
						</div>
					</div>
					<div class={styles.page}>
						{phase() === 0 ? (
							<div class={styles.response}>
								<Globe size={30} strokeWidth={1.5} aria-hidden="true" />
								<strong class={styles.newTabTitle}>{m.demo_hero_new_tab()}</strong>
								<span class={styles.searchPreview}>
									<Search size={15} aria-hidden="true" />
									{m.demo_browser_address_hint()}
								</span>
							</div>
						) : phase() === 1 ? (
							<div class={styles.response}>
								<span class={styles.spinner} aria-hidden="true" />
								<span>{m.demo_browser_loading()}</span>
							</div>
						) : (
							<div class={styles.response + ' ' + styles.errorPage}>
								<FileX size={29} strokeWidth={1.5} aria-hidden="true" />
								<span class={styles.http}>HTTP 404</span>
								<strong class={styles.notFound}>
									{m.demo_browser_404_title()}
								</strong>
								<span class={styles.blocked}>
									<ShieldCheck size={16} aria-hidden="true" />
									{m.demo_hero_blocked_by()}
								</span>
							</div>
						)}
					</div>
				</div>
			</div>
			<div class={styles.footer} data-testid="hero-demo-controls">
				<div class={styles.steps} role="group" aria-label={m.demo_step_navigation()}>
					<For each={steps}>
						{(label, index) => (
							<button
								type="button"
								class={styles.step}
								aria-pressed={phase() === index() ? 'true' : 'false'}
								onClick={() => {
									pause();
									select(index() as Phase);
								}}
							>
								<span class={styles.number}>0{index() + 1}</span>
								<span>{label()}</span>
							</button>
						)}
					</For>
				</div>
				<p class="sr-only">{captions[phase()]()}</p>
				<button
					type="button"
					class={styles.playback}
					aria-label={playing() ? m.demo_pause() : m.demo_play()}
					onClick={() => (running ? pause() : play())}
				>
					{playing() ? (
						<Pause size={15} aria-hidden="true" />
					) : (
						<Play size={15} aria-hidden="true" />
					)}
				</button>
			</div>
		</section>
	);
}
