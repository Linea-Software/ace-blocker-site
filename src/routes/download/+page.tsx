import {
	For,
	Loading,
	Show,
	createEffect,
	createMemo,
	createSignal,
	onCleanup,
	onSettled
} from 'solid-js';
import { useLocation } from '@solidjs/router';
import { Check, Copy, Terminal, Loader2 } from '@lucide/solid';
import Navbar from '$lib/components/Navbar';
import MarketingFooter from '$lib/components/marketing/MarketingFooter';
import PageSEO from '$lib/components/PageSEO';
import { isPublicDownloadEnabled } from '$lib/public-download-platforms';
import { installerArch, installerCommand } from './_components/installer-command';
import PlatformGrid, { type PlatformOption } from './_components/PlatformGrid';
import ChecksumCard from './_components/ChecksumCard';
import {
	IconBrandWindows,
	IconBrandApple,
	IconBrandUbuntu,
	IconDownload
} from './_components/PlatformIcons';
import { loadPageData } from '../../page-data';
import * as m from '$lib/paraglide/messages';
import './+page.css';

type PlatformId = 'windows' | 'macos' | 'linux';
type PlatformMeta = {
	version: string;
	size: number;
	fileName: string;
	os: PlatformId;
	architecture: string;
	hash: string;
};
type DownloadPageData = {
	isPro: boolean;
	requestedArch: string;
	platforms: Record<PlatformId, PlatformMeta | null>;
};

function requestedPlatform(search: string): PlatformId | null {
	const arch = new URLSearchParams(search).get('arch');
	if (arch === 'windows_x64' || arch === 'windows_arm64') return 'windows';
	if (arch === 'macos_universal' && isPublicDownloadEnabled('macos')) return 'macos';
	if (arch === 'linux_x64' || arch === 'linux_arm64') return 'linux';
	return null;
}

function detectPlatform(): PlatformId | null {
	if (typeof window === 'undefined') return null;
	const platform = window.navigator.platform.toLowerCase();
	const ua = window.navigator.userAgent.toLowerCase();
	if (platform.includes('win') || ua.includes('windows')) return 'windows';
	if (platform.includes('mac') || ua.includes('macintosh')) return 'macos';
	if (platform.includes('linux') || ua.includes('linux')) return 'linux';
	return null;
}

const sizeText = (meta: PlatformMeta | null) =>
	meta ? Math.round(meta.size / 1024 / 1024) + '\u00a0MB' : '—';

function DownloadContents(props: { data: DownloadPageData; search: string }) {
	const [detectedPlatform, setDetectedPlatform] = createSignal<PlatformId | null>(null);
	const [chosenPlatform, setChosenPlatform] = createSignal<PlatformId | null>(null);
	const [copiedPlatform, setCopiedPlatform] = createSignal<PlatformId | null>(null);
	const [isManualLoading, setManualLoading] = createSignal(false);
	const [commandScroller, setCommandScroller] = createSignal<HTMLPreElement | null>(null);
	const [hasCommandToLeft, setCommandLeft] = createSignal(false);
	const [hasCommandToRight, setCommandRight] = createSignal(false);
	let loadingTimer: ReturnType<typeof setTimeout> | undefined;

	const availablePlatforms = createMemo(() =>
		(['windows', 'macos', 'linux'] as PlatformId[]).filter(
			(platform) =>
				isPublicDownloadEnabled(platform) && props.data.platforms[platform] !== null
		)
	);

	const preferredPlatform = createMemo<PlatformId | null>(() => {
		const requested = requestedPlatform(props.search);
		if (requested) return requested;
		const detected = detectedPlatform();
		return detected && isPublicDownloadEnabled(detected) && props.data.platforms[detected]
			? detected
			: null;
	});

	const effectivePlatform = createMemo<PlatformId>(
		() =>
			chosenPlatform() ??
			preferredPlatform() ??
			availablePlatforms()[0] ??
			requestedPlatform(props.search) ??
			(detectedPlatform() && isPublicDownloadEnabled(detectedPlatform()!)
				? detectedPlatform()
				: null) ??
			'windows'
	);

	const selectedMeta = createMemo(() => props.data.platforms[effectivePlatform()] ?? null);
	const selectedCommand = createMemo(() => {
		const meta = selectedMeta();
		return meta
			? installerCommand(effectivePlatform(), meta.architecture, meta.fileName)
			: null;
	});

	const platformOptions = createMemo<PlatformOption[]>(() => [
		{
			id: 'windows',
			routeArch: installerArch(
				'windows',
				props.data.platforms.windows?.architecture ?? 'x64'
			),
			name: m.download_platform_windows(),
			icon: IconBrandWindows,
			size: sizeText(props.data.platforms.windows),
			version: props.data.platforms.windows?.version ?? null,
			ext: props.data.platforms.windows?.fileName?.endsWith('.exe') ? '.exe' : '.msi',
			details: m.download_platform_windows_details(),
			isAvailable: props.data.platforms.windows !== null
		},
		{
			id: 'macos',
			routeArch: installerArch('macos', props.data.platforms.macos?.architecture ?? 'x64'),
			name: m.download_platform_macos(),
			icon: IconBrandApple,
			size: sizeText(props.data.platforms.macos),
			version: props.data.platforms.macos?.version ?? null,
			ext: '.dmg',
			details: m.download_platform_macos_details(),
			isAvailable: props.data.platforms.macos !== null
		},
		{
			id: 'linux',
			routeArch: installerArch('linux', props.data.platforms.linux?.architecture ?? 'x64'),
			name: m.download_platform_linux(),
			icon: IconBrandUbuntu,
			size: sizeText(props.data.platforms.linux),
			version: props.data.platforms.linux?.version ?? null,
			ext: '.tar.gz',
			details: m.download_platform_linux_details(),
			isAvailable: props.data.platforms.linux !== null
		}
	]);

	const visibleOptions = createMemo(() =>
		platformOptions().filter((item) => isPublicDownloadEnabled(item.id as PlatformId))
	);

	function updateScrollHints() {
		const element = commandScroller();
		if (!element) {
			setCommandLeft(false);
			setCommandRight(false);
			return;
		}
		const maxScroll = Math.max(0, element.scrollWidth - element.clientWidth);
		setCommandLeft(element.scrollLeft > 1);
		setCommandRight(maxScroll - element.scrollLeft > 1);
	}

	onSettled(() => {
		setDetectedPlatform(detectPlatform());
		// Empty setup, since the observer is attached via the owned effect below.
	});

	createEffect(
		() => [commandScroller(), selectedCommand()] as const,
		([element, command]) => {
			if (!element || !command) {
				setCommandLeft(false);
				setCommandRight(false);
				return;
			}
			const observer = new ResizeObserver(updateScrollHints);
			observer.observe(element);
			updateScrollHints();
			return () => observer.disconnect();
		}
	);

	onCleanup(() => {
		if (loadingTimer) clearTimeout(loadingTimer);
	});

	async function copySelectedCommand() {
		const command = selectedCommand();
		if (!command) return;
		try {
			await navigator.clipboard.writeText(command);
			setCopiedPlatform(effectivePlatform());
		} catch {
			setCopiedPlatform(null);
		}
	}

	function choosePlatform(platform: PlatformId) {
		if (!isPublicDownloadEnabled(platform)) return;
		setChosenPlatform(platform);
		setCopiedPlatform(null);
		setManualLoading(false);
	}

	function handleManualDownload() {
		const meta = selectedMeta();
		if (!meta) return;
		setManualLoading(true);
		window.location.href = `/download/${installerArch(effectivePlatform(), meta.architecture)}`;
		if (loadingTimer) clearTimeout(loadingTimer);
		loadingTimer = setTimeout(() => setManualLoading(false), 2000);
	}

	function platformName(platform: PlatformId) {
		return platform === 'windows'
			? m.download_platform_windows()
			: platform === 'macos'
				? m.download_platform_macos()
				: m.download_platform_linux();
	}

	return (
		<>
			<Navbar isPro={props.data.isPro} />
			<main id="main-content" class="download-page">
				<section class="border-b border-border">
					<div class="ace-shell grid gap-8 py-10 lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] lg:items-start lg:gap-12 lg:py-14">
						<div class="min-w-0">
							<p class="font-mono text-xs text-muted-foreground">
								{m.download_release_label()}
							</p>
							<h1 class="mt-4 font-display text-5xl leading-[0.92] font-semibold tracking-tight sm:text-6xl">
								{m.download_platform_title()}
							</h1>
							<p class="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
								{m.download_platform_description()}
							</p>
						</div>

						<div
							class="min-w-0 overflow-hidden rounded-lg border border-border bg-card"
							data-testid="primary-installer-card"
						>
							<div class="border-b border-border px-4 py-4 sm:px-5">
								<p class="mb-3 text-xs font-semibold text-muted-foreground">
									{m.download_platform_select_label()}
								</p>
								<div
									class={
										visibleOptions().length === 2
											? 'grid grid-cols-2 gap-2'
											: 'grid grid-cols-3 gap-2'
									}
									role="group"
									aria-label={m.download_platform_select_label()}
								>
									<For each={visibleOptions()}>
										{(option) => {
											const PlatformIcon = option.icon;
											return (
												<button
													type="button"
													aria-pressed={
														effectivePlatform() === option.id
															? 'true'
															: 'false'
													}
													onClick={() =>
														choosePlatform(option.id as PlatformId)
													}
													class={[
														'inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-md border px-2 text-xs font-semibold transition-colors sm:text-sm',
														effectivePlatform() === option.id
															? 'border-foreground bg-foreground text-background'
															: 'border-border bg-background text-foreground hover:bg-accent'
													].join(' ')}
												>
													<PlatformIcon
														size={18}
														stroke={1.6}
														aria-hidden="true"
													/>
													<span class="min-w-0 truncate">
														{option.name}
													</span>
												</button>
											);
										}}
									</For>
								</div>
							</div>
							<div class="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
								<div class="flex min-w-0 flex-col gap-2">
									<button
										type="button"
										onClick={handleManualDownload}
										disabled={isManualLoading() || !selectedMeta()}
										class="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-foreground px-4 font-medium text-background hover:opacity-90 disabled:cursor-not-allowed disabled:border disabled:border-border disabled:bg-surface-control disabled:text-muted-foreground disabled:opacity-75"
									>
										<Show
											when={isManualLoading()}
											fallback={<IconDownload size={18} aria-hidden="true" />}
										>
											<Loader2
												class="size-4 animate-spin"
												aria-hidden="true"
											/>
										</Show>
										{m.download_manual_button()}
									</button>
								</div>
								<div class="min-w-0 border-t border-border pt-4">
									<p class="mb-2 inline-flex items-center gap-2 text-sm font-semibold">
										<Terminal class="size-4" aria-hidden="true" />
										{m.download_terminal_option_label()}
									</p>
									<div
										class="command-box relative min-w-0 rounded-md border border-border bg-background"
										data-testid="installer-command-box"
									>
										<button
											type="button"
											onClick={copySelectedCommand}
											disabled={!selectedCommand()}
											aria-label={m.download_command_copy_for({
												platform: platformName(effectivePlatform())
											})}
											class="command-copy absolute top-1 right-1 z-10 inline-flex min-h-8 items-center justify-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-xs font-medium hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed"
										>
											<Show
												when={
													copiedPlatform() === effectivePlatform() &&
													!!selectedCommand()
												}
												fallback={
													<>
														<Copy class="size-4" aria-hidden="true" />
														<span class="hidden sm:inline">
															{m.download_command_copy()}
														</span>
													</>
												}
											>
												<Check class="size-4" aria-hidden="true" />
												<span class="hidden sm:inline">
													{m.download_command_copied()}
												</span>
											</Show>
										</button>
										<Show
											when={selectedCommand()}
											fallback={
												<p class="px-3 py-3 pr-14 text-xs text-muted-foreground sm:pr-32">
													{m.download_not_available()}
												</p>
											}
										>
											<pre
												role="region"
												ref={(element) => setCommandScroller(element)}
												onScroll={updateScrollHints}
												tabindex={0}
												aria-label={m.download_terminal_option_label()}
												class="command-scroll min-w-0 overflow-x-auto py-3 pr-14 pl-3 font-mono text-xs leading-relaxed sm:pr-32"
											>
												<code>{selectedCommand()}</code>
											</pre>
											<div
												aria-hidden="true"
												class={[
													'command-fade command-fade-left pointer-events-none absolute top-0 bottom-1.5 left-0 z-[1] w-10 rounded-l-md',
													hasCommandToLeft() && 'visible'
												]
													.filter(Boolean)
													.join(' ')}
											/>
											<div
												aria-hidden="true"
												class={[
													'command-fade command-fade-right pointer-events-none absolute top-0 right-0 bottom-1.5 z-[1] w-10 rounded-r-md',
													hasCommandToRight() && 'visible'
												]
													.filter(Boolean)
													.join(' ')}
											/>
										</Show>
									</div>
								</div>
							</div>
							<Show when={selectedMeta()}>
								{(meta) => (
									<div
										class="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border px-4 py-3 font-mono text-xs text-muted-foreground sm:px-5"
										data-testid="installer-release-metadata"
									>
										<span>v{meta().version}</span>
										<span aria-hidden="true">·</span>
										<span>{sizeText(meta())}</span>
									</div>
								)}
							</Show>
						</div>
					</div>
				</section>

				<section class="border-b border-border bg-card py-12 sm:py-16">
					<div class="ace-shell">
						<PlatformGrid
							platforms={visibleOptions()}
							detectedArch={installerArch(
								effectivePlatform(),
								selectedMeta()?.architecture ?? 'x64'
							)}
						/>
					</div>
				</section>
				<Show when={selectedMeta()?.hash}>
					{(hash) => (
						<section class="py-12 sm:py-16">
							<div class="ace-shell grid gap-7 lg:grid-cols-[0.6fr_1.4fr] lg:items-start">
								<div>
									<h2 class="font-display text-3xl font-semibold">
										{m.download_integrity_title()}
									</h2>
									<p class="mt-3 max-w-md leading-relaxed text-muted-foreground">
										{m.download_integrity_description()}
									</p>
								</div>
								<ChecksumCard hash={hash()} />
							</div>
						</section>
					)}
				</Show>
			</main>
		</>
	);
}

export default function DownloadPage() {
	const location = useLocation();
	const response = createMemo(
		() => loadPageData(location.pathname, location.search) as Promise<DownloadPageData>
	);
	return (
		<>
			<PageSEO title={m.page_title_download()} description={m.download_description()} />
			<Loading
				fallback={
					<>
						<Navbar />
						<main id="main-content" class="ace-shell min-h-80 py-16" aria-busy="true">
							<p class="text-muted-foreground">{m.download_platform_title()}</p>
						</main>
					</>
				}
			>
				<DownloadContents data={response()} search={location.search} />
			</Loading>
			<MarketingFooter />
		</>
	);
}
