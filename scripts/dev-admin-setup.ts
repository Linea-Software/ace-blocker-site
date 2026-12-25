import {
	assertLocalDevelopmentDatabase,
	DEFAULT_DEVELOPMENT_ADMIN,
	resolveDevelopmentAdmin
} from '../src/lib/server/config/dev-admin';

/**
 * Minimal `.env` parser for in-memory setup and tests without relying on `dotenv`.
 */
export function parseEnvContent(content: string): Record<string, string> {
	const result: Record<string, string> = {};
	for (const rawLine of content.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line || line.startsWith('#')) continue;
		const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
		if (!match) continue;
		const key = match[1];
		let value = match[2].trim();
		if (
			(value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
			(value.startsWith("'") && value.endsWith("'") && value.length >= 2)
		) {
			const quote = value[0];
			value = value.slice(1, -1);
			if (quote === '"') {
				value = value
					.replace(/\\n/g, '\n')
					.replace(/\\r/g, '\r')
					.replace(/\\"/g, '"')
					.replace(/\\\\/g, '\\');
			}
		} else {
			const commentIndex = value.search(/\s+#/);
			if (commentIndex !== -1) value = value.slice(0, commentIndex).trim();
		}
		result[key] = value;
	}
	return result;
}

/**
 * Prepare local development admin credentials without overwriting any
 * non-empty values. Intended for bun run setup; safe to unit-test in memory.
 */
export function configureDevelopmentAdminEnv(content: string): {
	content: string;
	changed: boolean;
	email: string;
} {
	const environment = parseEnvContent(content);
	assertLocalDevelopmentDatabase(environment);
	const { email } = resolveDevelopmentAdmin(environment);
	const newline = content.includes('\r\n') ? '\r\n' : '\n';
	let updated = content;
	let changed = false;

	for (const [key, value] of Object.entries({
		DEFAULT_ADMIN_EMAIL: DEFAULT_DEVELOPMENT_ADMIN.email,
		DEFAULT_ADMIN_USERNAME: DEFAULT_DEVELOPMENT_ADMIN.username,
		DEFAULT_ADMIN_PASSWORD: DEFAULT_DEVELOPMENT_ADMIN.password
	})) {
		if (environment[key]?.trim()) continue;
		const setting = `${key}="${value}"`;
		const definition = new RegExp(`^[ \\t]*(?:export[ \\t]+)?${key}[ \\t]*=[^\\r\\n]*`, 'gm');
		if (definition.test(updated)) {
			updated = updated.replace(definition, setting);
		} else {
			if (updated && !updated.endsWith('\n')) updated += newline;
			updated += `${setting}${newline}`;
		}
		changed = true;
	}

	return { content: updated, changed, email };
}
