import { getAccessToken } from '../auth/authClient';

const apiBaseUrl =
	(import.meta.env.PUBLIC_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') ||
	'/api';

export async function apiFetch<T>(
	path: string,
	init: RequestInit = {},
): Promise<{ ok: boolean; status: number; data: T | null }> {
	const token = await getAccessToken();
	if (!token) {
		return { ok: false, status: 401, data: null };
	}

	const headers = new Headers(init.headers);
	headers.set('Authorization', `Bearer ${token}`);
	if (init.body && !headers.has('Content-Type')) {
		headers.set('Content-Type', 'application/json');
	}

	const normalizedPath = path.startsWith('/') ? path : `/${path}`;
	const res = await fetch(`${apiBaseUrl}${normalizedPath}`, {
		...init,
		headers,
	});

	if (!res.ok) {
		return { ok: false, status: res.status, data: null };
	}

	const text = await res.text();
	if (!text) {
		return { ok: true, status: res.status, data: null };
	}

	return {
		ok: true,
		status: res.status,
		data: JSON.parse(text) as T,
	};
}
