import { createSignal } from 'solid-js';

export interface AuthUser {
	id: string;
	email: string;
	name?: string | null;
	image?: string | null;
}

const DEFAULT_NEON_AUTH_URL =
	'https://ep-bold-sea-be5ygxir.neonauth.c-9.us-east-2.aws.neon.tech/neondb/auth';

const neonAuthUrl =
	(import.meta.env.PUBLIC_NEON_AUTH_URL as string | undefined)?.trim() ||
	DEFAULT_NEON_AUTH_URL;

async function loadNeonAuthClient() {
	const [{ createAuthClient }, { BetterAuthVanillaAdapter }] = await Promise.all([
		import('@neon/auth'),
		import('@neon/auth/vanilla'),
	]);
	return createAuthClient(neonAuthUrl, {
		adapter: BetterAuthVanillaAdapter(),
	});
}

type NeonAuthClient = Awaited<ReturnType<typeof loadNeonAuthClient>>;
let clientPromise: Promise<NeonAuthClient | null> | null = null;

async function getAuthClient(): Promise<NeonAuthClient | null> {
	if (typeof window === 'undefined') return null;
	if (!clientPromise) {
		clientPromise = loadNeonAuthClient();
	}
	return clientPromise;
}

const [authUser, setAuthUser] = createSignal<AuthUser | null>(null);
const [authLoading, setAuthLoading] = createSignal(true);
let sessionInitPromise: Promise<AuthUser | null> | null = null;
let cachedJwt: { token: string; expiresAtMs: number; userId: string } | null = null;

export { authUser, authLoading };

function extractErrorMessage(err: unknown, fallback: string): string {
	if (err && typeof err === 'object' && 'message' in err) {
		const msg = (err as { message?: unknown }).message;
		if (typeof msg === 'string' && msg.trim().length > 0) return msg;
	}
	return fallback;
}

export async function refreshSession(force = false): Promise<AuthUser | null> {
	const client = await getAuthClient();
	if (!client) return null;
	if (!force && sessionInitPromise) return sessionInitPromise;

	sessionInitPromise = (async () => {
		setAuthLoading(true);
		try {
			const res = await client.getSession();
			const user = (res?.data as { user?: AuthUser } | null)?.user ?? null;
			setAuthUser(user);
			return user;
		} catch {
			setAuthUser(null);
			return null;
		} finally {
			setAuthLoading(false);
		}
	})();

	return sessionInitPromise;
}

export async function getAccessToken(): Promise<string | null> {
	if (typeof window === 'undefined') return null;
	const user = authUser();
	if (!user) {
		cachedJwt = null;
		return null;
	}
	if (cachedJwt && cachedJwt.userId === user.id && Date.now() < cachedJwt.expiresAtMs) {
		return cachedJwt.token;
	}
	try {
		const res = await fetch(`${neonAuthUrl.replace(/\/+$/, '')}/token`, {
			method: 'GET',
			credentials: 'include',
		});
		if (!res.ok) return null;
		const data = (await res.json()) as { token?: string };
		const token = typeof data?.token === 'string' && data.token.length > 0 ? data.token : null;
		if (token) {
			cachedJwt = { token, expiresAtMs: Date.now() + 10 * 60 * 1000, userId: user.id };
		}
		return token;
	} catch {
		return null;
	}
}

export async function signInWithEmail(
	email: string,
	password: string,
): Promise<{ error?: string }> {
	const client = await getAuthClient();
	if (!client) return { error: 'Solo disponible en el navegador.' };
	try {
		const res = await client.signIn.email({ email, password });
		if (res?.error) {
			return { error: extractErrorMessage(res.error, 'Credenciales inválidas.') };
		}
		await refreshSession(true);
		return {};
	} catch (err) {
		return { error: extractErrorMessage(err, 'No se pudo iniciar sesión.') };
	}
}

export async function signUpWithEmail(
	name: string,
	email: string,
	password: string,
): Promise<{ error?: string }> {
	const client = await getAuthClient();
	if (!client) return { error: 'Solo disponible en el navegador.' };
	try {
		const res = await client.signUp.email({ name, email, password });
		if (res?.error) {
			return { error: extractErrorMessage(res.error, 'No se pudo crear la cuenta.') };
		}
		await refreshSession(true);
		return {};
	} catch (err) {
		return { error: extractErrorMessage(err, 'No se pudo crear la cuenta.') };
	}
}

export async function signInWithGoogle(callbackURL = '/'): Promise<{ error?: string }> {
	const client = await getAuthClient();
	if (!client) return { error: 'Solo disponible en el navegador.' };
	try {
		const origin = window.location.origin;
		const fullCallback = callbackURL.startsWith('http')
			? callbackURL
			: `${origin}${callbackURL}`;
		const res = await client.signIn.social({
			provider: 'google',
			callbackURL: fullCallback,
		});
		if (res?.error) {
			return { error: extractErrorMessage(res.error, 'No se pudo iniciar con Google.') };
		}
		return {};
	} catch (err) {
		return { error: extractErrorMessage(err, 'No se pudo iniciar con Google.') };
	}
}

export async function signOutUser(): Promise<void> {
	cachedJwt = null;
	const client = await getAuthClient();
	try {
		if (client) await client.signOut();
	} finally {
		setAuthUser(null);
		sessionInitPromise = null;
	}
}
