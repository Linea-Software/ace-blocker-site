import { Title } from '@solidjs/meta';
import * as m from '$lib/paraglide/messages';
import Navbar from '$lib/components/Navbar';
export default function NotFound() {
    return (
        <>
            <Title>404 — Ace Blocker</Title>
            <Navbar />
            <main id="main-content" class="ace-shell py-24">
                <h1 class="font-display text-5xl font-semibold">404</h1>
                <p class="mt-5 text-muted-foreground">The requested page does not exist.</p>
                <a href="/" class="mt-8 inline-flex rounded-md border border-border px-4 py-3 font-medium">
                    {m.site_brand_name()}
                </a>
            </main>
        </>
    );
}
