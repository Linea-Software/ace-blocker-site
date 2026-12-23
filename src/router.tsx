import { lazy } from 'solid-js';
import { createRouter } from '@solidjs/router';

// Public pages are server-rendered at their existing English and localized
// URLs. Authenticated routes will join this table as they are ported.
const publicPages = [
	{ path: '/', component: lazy(() => import('./routes/+page')) },
	{ path: '/about', component: lazy(() => import('./routes/about/+page')) },
	{ path: '/faq', component: lazy(() => import('./routes/faq/+page')) },
	{ path: '/terms', component: lazy(() => import('./routes/terms/+page')) },
	{ path: '/privacy', component: lazy(() => import('./routes/privacy/+page')) },
	{
		path: '/features/network-blocks',
		component: lazy(() => import('./routes/features/network-blocks/+page'))
	},
	{
		path: '/features/resistance',
		component: lazy(() => import('./routes/features/resistance/+page'))
	},
	{ path: '/get-pro', component: lazy(() => import('./routes/get-pro/+page')) },
	{ path: '/signin', component: lazy(() => import('./routes/signin/+page')) },
	{ path: '/signup', component: lazy(() => import('./routes/signup/+page')) },
	{ path: '/forgot-password', component: lazy(() => import('./routes/forgot-password/+page')) },
	{ path: '/connect', component: lazy(() => import('./routes/connect/+page')) },
	{ path: '/download', component: lazy(() => import('./routes/download/+page')) }
];

const localizedPages = ['', '/it', '/de', '/es'].flatMap((prefix) =>
	publicPages.map((page) => ({
		path: (prefix + page.path).replace(/\/$/, '') || '/',
		component: page.component
	}))
);

// Kept explicit until all page components have been ported from Svelte.
export const Router = createRouter({
	routes: [
		...localizedPages,
		{ path: '*404', component: lazy(() => import('./routes/NotFound')) }
	]
});
