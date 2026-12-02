import { Show, onMount, type Component } from 'solid-js';
import {
	authLoading,
	authUser,
	refreshSession,
	signOutUser,
} from '../../shared/auth/authClient';

export const AuthStatus: Component = () => {
	onMount(() => {
		void refreshSession();
	});

	const handleSignOut = async () => {
		await signOutUser();
	};

	return (
		<Show
			when={!authLoading()}
			fallback={
				<span class="font-mono text-[11px] text-muted-foreground/70">...</span>
			}
		>
			<Show
				when={authUser()}
				fallback={
					<a
						href="/login"
						class="rounded-[3px] border border-border bg-card px-2.5 py-1 font-mono text-[11px] text-foreground transition-colors hover:border-aka hover:text-aka"
					>
						entrar
					</a>
				}
			>
				{(user) => (
					<div class="flex items-center gap-2">
						<span
							class="hidden max-w-[140px] truncate font-mono text-[11px] text-muted-foreground sm:inline"
							title={user().email}
						>
							{user().name || user().email}
						</span>
						<button
							type="button"
							onClick={handleSignOut}
							class="rounded-[3px] border border-border bg-card px-2.5 py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:border-aka hover:text-aka"
						>
							salir
						</button>
					</div>
				)}
			</Show>
		</Show>
	);
};
