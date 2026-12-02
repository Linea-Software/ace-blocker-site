import { createMemo, For, Show } from 'solid-js';
import * as m from '$lib/paraglide/messages';
import { getDiagnosticsData } from './data';

const labels: Record<string, () => string> = {
	starting: m.admin_diagnostics_starting,
	reconnecting: m.admin_diagnostics_reconnecting,
	unavailable: m.admin_diagnostics_unavailable,
	connected: m.admin_diagnostics_connected,
	pending: m.admin_diagnostics_pending,
	connection_failed: m.admin_diagnostics_connection_failed,
	status_failed: m.admin_diagnostics_status_failed,
	ok: m.admin_diagnostics_ok
};
const label = (value: string) => labels[value]?.() ?? value;
const utc = (value: Date | string | null) =>
	value === null ? '—' : new Date(value).toISOString().replace('T', ' ').slice(0, 19);
const header = 'px-4 py-3 text-left font-medium text-muted-foreground';
const cell = 'px-4 py-3';

export default function AdminDiagnosticsPage() {
	const data = createMemo(() => getDiagnosticsData());
	return (
		<div class="space-y-6">
			<div class="space-y-2">
				<h1 class="text-2xl font-semibold">{m.admin_diagnostics_title()}</h1>
				<p class="text-sm text-muted-foreground">{m.admin_diagnostics_description()}</p>
				<p class="text-xs text-muted-foreground">{m.admin_diagnostics_limit()}</p>
			</div>
			<Show when={data()}>
				{(current) => (
					<div class="space-y-6">
						<section class="min-w-0 overflow-hidden rounded-md border border-border bg-card">
							<h2 class="border-b px-4 py-3 font-semibold">
								{m.admin_diagnostics_frequency()}
							</h2>
							<Show
								when={current().groups.length > 0}
								fallback={
									<p class="p-4 text-sm text-muted-foreground">
										{m.admin_diagnostics_empty()}
									</p>
								}
							>
								<div class="overflow-x-auto">
									<table class="w-full text-sm whitespace-nowrap">
										<thead class="border-b bg-muted/40">
											<tr>
												<th scope="col" class={header}>
													{m.admin_diagnostics_check()}
												</th>
												<th scope="col" class={header}>
													{m.admin_diagnostics_connection()}
												</th>
												<th scope="col" class={header}>
													{m.admin_diagnostics_version()}
												</th>
												<th scope="col" class={header}>
													{m.admin_diagnostics_platform()}
												</th>
												<th scope="col" class={header}>
													{m.admin_diagnostics_count()}
												</th>
											</tr>
										</thead>
										<tbody class="divide-y">
											<For each={current().groups}>
												{(row) => (
													<tr>
														<td class={cell}>{label(row.lastCheck)}</td>
														<td class={cell}>
															{label(row.connection)}
														</td>
														<td class={cell + ' font-mono'}>
															{row.appVersion}
														</td>
														<td class={cell}>{row.platform}</td>
														<td
															class={cell + ' font-mono tabular-nums'}
														>
															{row.count}
														</td>
													</tr>
												)}
											</For>
										</tbody>
									</table>
								</div>
							</Show>
						</section>
						<section class="min-w-0 overflow-hidden rounded-md border border-border bg-card">
							<h2 class="border-b px-4 py-3 font-semibold">
								{m.admin_diagnostics_recent()}
							</h2>
							<Show
								when={current().reports.length > 0}
								fallback={
									<p class="p-4 text-sm text-muted-foreground">
										{m.admin_diagnostics_empty()}
									</p>
								}
							>
								<div class="overflow-x-auto">
									<table class="w-full text-sm whitespace-nowrap">
										<thead class="border-b bg-muted/40">
											<tr>
												<th scope="col" class={header}>
													{m.admin_diagnostics_received()}
												</th>
												<th scope="col" class={header}>
													{m.admin_diagnostics_check()}
												</th>
												<th scope="col" class={header}>
													{m.admin_diagnostics_connection()}
												</th>
												<th scope="col" class={header}>
													{m.admin_diagnostics_version()}
												</th>
												<th scope="col" class={header}>
													{m.admin_diagnostics_platform()}
												</th>
												<th scope="col" class={header}>
													{m.admin_diagnostics_arch()}
												</th>
												<th scope="col" class={header}>
													{m.admin_diagnostics_checked()}
												</th>
												<th scope="col" class={header}>
													{m.admin_diagnostics_schema()}
												</th>
												<th scope="col" class={header}>
													{m.admin_diagnostics_id()}
												</th>
											</tr>
										</thead>
										<tbody class="divide-y">
											<For each={current().reports}>
												{(row) => (
													<tr>
														<td class={cell + ' font-mono'}>
															{utc(row.receivedAt)}
														</td>
														<td class={cell}>{label(row.lastCheck)}</td>
														<td class={cell}>
															{label(row.connection)}
														</td>
														<td class={cell + ' font-mono'}>
															{row.appVersion}
														</td>
														<td class={cell}>{row.platform}</td>
														<td class={cell + ' font-mono'}>
															{row.arch}
														</td>
														<td class={cell + ' font-mono'}>
															{utc(row.checkedAt)}
														</td>
														<td class={cell + ' font-mono'}>
															{row.schemaVersion}
														</td>
														<td class={cell + ' font-mono text-xs'}>
															{row.id}
														</td>
													</tr>
												)}
											</For>
										</tbody>
									</table>
								</div>
							</Show>
						</section>
					</div>
				)}
			</Show>
		</div>
	);
}
