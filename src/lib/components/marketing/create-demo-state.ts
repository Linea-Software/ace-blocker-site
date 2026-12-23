import { createSignal } from 'solid-js';

/**
 * A small synchronous reactive object for the deterministic marketing demos.
 *
 * Svelte's source walkthrough modifies multiple flags in sequence and reads
 * each immediately. Solid 2 signals commit per microtask, so a normal store
 * would change the order those steps observe. This proxy keeps an immediate
 * backing value and invalidates Solid computations after mutations.
 *
 * Keep it local to simulated demo state: never use it for auth, entitlements,
 * server/engine data or remotely persisted product state.
 */
export function createDemoState<T extends object>(initial: T): T {
    const [revision, invalidate] = createSignal(0);
    const proxies = new WeakMap<object, object>();

    function wrap<V>(value: V): V {
        if (typeof value !== 'object' || value === null ||
            value instanceof Date || value instanceof RegExp) return value;

        const target = value as object;
        const proto = Object.getPrototypeOf(target);
        // Never proxy DOM nodes, Dates, third-party class instances or browser APIs.
        if (!Array.isArray(target) && proto !== Object.prototype && proto !== null) return value;
        const existing = proxies.get(target);
        if (existing) return existing as V;

        const proxy = new Proxy(target, {
            get(inner, property, receiver) {
                revision();
                return wrap(Reflect.get(inner, property, receiver));
            },
            set(inner, property, newValue, receiver) {
                const changed = !Object.is(Reflect.get(inner, property, receiver), newValue);
                const written = Reflect.set(inner, property, newValue, receiver);
                if (written && changed) invalidate(v => v + 1);
                return written;
            },
            deleteProperty(inner, property) {
                const deleted = Reflect.deleteProperty(inner, property);
                if (deleted) invalidate(v => v + 1);
                return deleted;
            }
        });

        proxies.set(target, proxy);
        return proxy as V;
    }

    return wrap(initial);
}
