import { defineConfig, loadEnv, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';
import solid from '@solidjs/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { assertDevelopmentEnvironment } from './src/lib/server/config/development';

function requireDevelopmentEnvironment(): Plugin {
    return {
        name: 'ace-development-startup-env',
        apply: 'serve',
        configureServer(server) {
            if (process.env.VITEST) return;
            const loaded = loadEnv(server.config.mode, server.config.envDir, '');
            assertDevelopmentEnvironment({ ...process.env, ...loaded });
        }
    };
}

export default defineConfig({
    plugins: [
        requireDevelopmentEnvironment(),
        tailwindcss(),
        solid({
            start: { middleware: './src/middleware.ts', nodeServer: true },
            ssr: true,
            serverFunctions: true,
            diagnostics: true
        }),
        paraglideVitePlugin({
            project: './project.inlang',
            outdir: './src/lib/paraglide',
            strategy: ['url', 'baseLocale']
        })
    ],
    resolve: {
        alias: {
            $lib: fileURLToPath(new URL('./src/lib', import.meta.url))
        }
    },
    server: {
        port: 5173
    }
});
