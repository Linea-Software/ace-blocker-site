import { onSettled } from 'solid-js';

export type ThemePreference = 'light' | 'dark' | 'system';
const key = 'mode-watcher-mode';

/** Match the previous mode-watcher storage key and system preference. */
export function applyTheme(): () => void {
    const root = document.documentElement;
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    const stored = localStorage.getItem(key);
    const preference: ThemePreference =
        stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'light';

    function update() {
        const current = localStorage.getItem(key) || preference;
        root.classList.toggle('dark', current === 'dark' || (current === 'system' && system.matches));
    }

    update();
    system.addEventListener('change', update);
    window.addEventListener('storage', update);
    return () => {
        system.removeEventListener('change', update);
        window.removeEventListener('storage', update);
    };
}

/** Call once in the app root. CSS dark variant controls palette and artwork. */
export function initializeTheme() {
    onSettled(() => applyTheme());
}

export function setThemePreference(mode: ThemePreference) {
    localStorage.setItem(key, mode);
    const dark = mode === 'dark' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
}
