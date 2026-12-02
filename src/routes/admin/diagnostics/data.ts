import { query } from '@solidjs/router';
import { assertAdminSession } from '../auth';
import { readDiagnostics } from '$lib/server/diagnostics';

export const getDiagnosticsData = query(async () => {
	'use server';
	await assertAdminSession();
	return readDiagnostics();
}, 'admin-diagnostics');
