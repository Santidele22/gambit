import type { APIRoute } from 'astro';

const DEFAULT_BACKEND_URL = 'https://gambit-api-xihd.onrender.com';

async function resolveBackendUrl(): Promise<string> {
	try {
		const mod = (await import('cloudflare:workers' as string)) as {
			env?: Record<string, string | undefined>;
		};
		const fromCf = mod?.env?.BACKEND_URL;
		if (fromCf) return fromCf.replace(/\/+$/, '');
	} catch {
		// Not running inside Cloudflare Workers (e.g., local Node dev).
	}
	return (process.env.BACKEND_URL ?? DEFAULT_BACKEND_URL).replace(/\/+$/, '');
}

export const ALL: APIRoute = async ({ params, request }) => {
	const path = params.path ?? '';
	const incomingUrl = new URL(request.url);
	const backendUrl = await resolveBackendUrl();
	const targetUrl = `${backendUrl}/${path}${incomingUrl.search}`;

	const headers = new Headers();
	const auth = request.headers.get('authorization');
	if (auth) headers.set('authorization', auth);
	const contentType = request.headers.get('content-type');
	if (contentType) headers.set('content-type', contentType);
	const accept = request.headers.get('accept');
	if (accept) headers.set('accept', accept);

	const method = request.method.toUpperCase();
	const hasBody = method !== 'GET' && method !== 'HEAD';

	const upstream = await fetch(targetUrl, {
		method,
		headers,
		body: hasBody ? await request.arrayBuffer() : undefined,
	});

	const responseHeaders = new Headers();
	const upstreamType = upstream.headers.get('content-type');
	if (upstreamType) responseHeaders.set('content-type', upstreamType);

	return new Response(upstream.body, {
		status: upstream.status,
		headers: responseHeaders,
	});
};
