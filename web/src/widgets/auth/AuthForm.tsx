import { Show, createSignal, onMount, type Component } from 'solid-js';
import {
	authLoading,
	authUser,
	refreshSession,
	signInWithEmail,
	signInWithGoogle,
	signOutUser,
	signUpWithEmail,
} from '../../shared/auth/authClient';

function safeRedirectTarget(): string {
	if (typeof window === 'undefined') return '/';
	const next = new URLSearchParams(window.location.search).get('next') ?? '/';
	return next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

export const AuthForm: Component = () => {
	const [mode, setMode] = createSignal<'signin' | 'signup'>('signin');
	const [name, setName] = createSignal('');
	const [email, setEmail] = createSignal('');
	const [password, setPassword] = createSignal('');
	const [busy, setBusy] = createSignal(false);
	const [errorMsg, setErrorMsg] = createSignal('');

	onMount(() => {
		void refreshSession();
	});

	const handleSubmit = async (e: Event) => {
		e.preventDefault();
		setErrorMsg('');
		const trimmedEmail = email().trim();
		const pwd = password();
		if (!trimmedEmail || !pwd) {
			setErrorMsg('Completá email y contraseña.');
			return;
		}
		if (mode() === 'signup' && pwd.length < 8) {
			setErrorMsg('La contraseña debe tener al menos 8 caracteres.');
			return;
		}

		setBusy(true);
		const result =
			mode() === 'signin'
				? await signInWithEmail(trimmedEmail, pwd)
				: await signUpWithEmail(name().trim() || trimmedEmail.split('@')[0], trimmedEmail, pwd);
		setBusy(false);

		if (result.error) {
			setErrorMsg(result.error);
			return;
		}
		window.location.href = safeRedirectTarget();
	};

	const handleGoogle = async () => {
		setErrorMsg('');
		setBusy(true);
		const result = await signInWithGoogle(safeRedirectTarget());
		if (result.error) {
			setBusy(false);
			setErrorMsg(result.error);
		}
	};

	return (
		<div class="mx-auto max-w-md rounded-[6px] border border-border bg-card p-6 sm:p-8">
			<div class="mb-6 flex items-center gap-3">
				<span class="hanko size-8 rounded-[4px] font-mono text-xs font-semibold">♞</span>
				<div>
					<h1 class="font-mincho text-2xl font-semibold tracking-tight">
						{mode() === 'signin' ? 'Iniciar sesión' : 'Crear cuenta'}
					</h1>
					<p class="font-mono text-[11px] text-muted-foreground">
						Tu historial, cicatrices y progreso quedan aislados en tu cuenta.
					</p>
				</div>
			</div>

			<Show
				when={!authLoading() && authUser()}
				fallback={
					<>
						<div class="mb-5 grid grid-cols-2 gap-1 rounded-[4px] border border-border bg-background p-1 font-mono text-[11px]">
							<button
								type="button"
								onClick={() => {
									setMode('signin');
									setErrorMsg('');
								}}
								class={`rounded-[3px] py-1.5 transition-colors ${
									mode() === 'signin'
										? 'bg-card font-semibold text-foreground shadow-xs'
										: 'text-muted-foreground hover:text-foreground'
								}`}
							>
								Entrar
							</button>
							<button
								type="button"
								onClick={() => {
									setMode('signup');
									setErrorMsg('');
								}}
								class={`rounded-[3px] py-1.5 transition-colors ${
									mode() === 'signup'
										? 'bg-card font-semibold text-foreground shadow-xs'
										: 'text-muted-foreground hover:text-foreground'
								}`}
							>
								Registrarse
							</button>
						</div>

						<form onSubmit={handleSubmit} class="space-y-4">
							<Show when={mode() === 'signup'}>
								<label class="block">
									<span class="mb-1 block font-mono text-[11px] text-muted-foreground">
										Nombre
									</span>
									<input
										type="text"
										value={name()}
										onInput={(e) => setName(e.currentTarget.value)}
										placeholder="Tu nombre"
										autocomplete="name"
										class="w-full rounded-[4px] border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-aka"
									/>
								</label>
							</Show>

							<label class="block">
								<span class="mb-1 block font-mono text-[11px] text-muted-foreground">
									Email
								</span>
								<input
									type="email"
									required
									value={email()}
									onInput={(e) => setEmail(e.currentTarget.value)}
									placeholder="vos@ejemplo.com"
									autocomplete="email"
									class="w-full rounded-[4px] border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-aka"
								/>
							</label>

							<label class="block">
								<span class="mb-1 block font-mono text-[11px] text-muted-foreground">
									Contraseña
								</span>
								<input
									type="password"
									required
									value={password()}
									onInput={(e) => setPassword(e.currentTarget.value)}
									placeholder="••••••••"
									autocomplete={mode() === 'signin' ? 'current-password' : 'new-password'}
									class="w-full rounded-[4px] border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-aka"
								/>
							</label>

							<Show when={errorMsg()}>
								<p class="rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 font-mono text-[11.5px] text-destructive">
									{errorMsg()}
								</p>
							</Show>

							<button
								type="submit"
								disabled={busy()}
								class="w-full rounded-[4px] bg-aka px-4 py-2.5 font-mono text-xs font-semibold text-white transition-colors hover:bg-aka-deep disabled:opacity-60"
							>
								{busy()
									? 'Procesando…'
									: mode() === 'signin'
										? 'Entrar con email'
										: 'Crear cuenta'}
							</button>
						</form>

						<div class="my-5 flex items-center gap-3">
							<div class="h-px flex-1 bg-border" />
							<span class="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
								o
							</span>
							<div class="h-px flex-1 bg-border" />
						</div>

						<button
							type="button"
							disabled={busy()}
							onClick={handleGoogle}
							class="flex w-full items-center justify-center gap-2 rounded-[4px] border border-border bg-background px-4 py-2.5 font-mono text-xs text-foreground transition-colors hover:border-aka hover:text-aka disabled:opacity-60"
						>
							Continuar con Google
						</button>
					</>
				}
			>
				{(user) => (
					<div class="space-y-4">
						<div class="rounded-[4px] border border-border bg-background p-4">
							<p class="font-mono text-[11px] text-muted-foreground">Sesión activa</p>
							<p class="mt-1 font-medium text-foreground">{user().name || user().email}</p>
							<p class="font-mono text-[11px] text-muted-foreground">{user().email}</p>
						</div>
						<div class="flex gap-2">
							<a
								href="/"
								class="flex-1 rounded-[4px] bg-aka px-4 py-2 text-center font-mono text-xs font-semibold text-white transition-colors hover:bg-aka-deep"
							>
								Ir a Jugar
							</a>
							<a
								href="/estudiar"
								class="flex-1 rounded-[4px] border border-border bg-background px-4 py-2 text-center font-mono text-xs text-foreground transition-colors hover:border-aka hover:text-aka"
							>
								Ir a Estudiar
							</a>
						</div>
						<button
							type="button"
							onClick={() => void signOutUser()}
							class="w-full rounded-[4px] border border-border bg-background px-4 py-2 font-mono text-xs text-muted-foreground transition-colors hover:border-aka hover:text-aka"
						>
							Cerrar sesión
						</button>
					</div>
				)}
			</Show>
		</div>
	);
};
