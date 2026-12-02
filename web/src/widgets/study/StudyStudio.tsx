import { Chess, type Square } from 'chess.js';
import {
	For,
	Show,
	createEffect,
	createMemo,
	createSignal,
	onCleanup,
	onMount,
	type Component,
} from 'solid-js';
import { apiFetch } from '../../shared/api/client';
import { authUser } from '../../shared/auth/authClient';
import {
	ANNOTATION_FILLS,
	computeArrowGeometry,
	type BoardArrow,
} from '../../features/chess/annotations';
import { getRivalById } from '../../features/chess/rivals';
import { playChessSound } from '../../features/chess/sound';
import { StockfishWorkerEngine } from '../../features/chess/uci';
import {
	ENDGAME_DRILLS,
	OPENING_DRILLS,
	STRATEGY_DRILLS,
	TACTIC_DRILLS,
	type EndgameDrill,
	type OpeningDrill,
	type StrategyDrill,
	type TacticDrill,
} from '../../features/study/catalog';
import {
	parsePgnWithClocks,
	reviewLocalScar,
	type LocalScar,
	type ParsedPly,
} from '../../features/study/pgnClock';
import { ChessPiece } from '../chess/ChessPieces';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;
const SCARS_KEY = 'gambit_scars_v1';

interface ServerScar {
	id: string;
	fen: string;
	bestMoveUci: string;
	playedMoveUci: string;
	userNote: string;
	easeFactor: number;
	intervalDays: number;
	reps: number;
	nextReviewAt: string;
}

function mapServerScar(s: ServerScar): LocalScar {
	return {
		id: s.id,
		fen: s.fen,
		bestMoveUci: s.bestMoveUci,
		playedMoveUci: s.playedMoveUci,
		note: s.userNote,
		easeFactor: s.easeFactor,
		intervalDays: s.intervalDays,
		reps: s.reps,
		nextReviewAt: s.nextReviewAt,
	};
}

type StudyTab = 'lupa' | 'autopsia' | 'finales' | 'tactica' | 'planes';

function randomSquare(): Square {
	const f = FILES[Math.floor(Math.random() * 8)];
	const r = RANKS[Math.floor(Math.random() * 8)];
	return `${f}${r}` as Square;
}

export const StudyStudio: Component = () => {
	const chess = new Chess();
	let engine: StockfishWorkerEngine | null = null;

	const [tab, setTab] = createSignal<StudyTab>('lupa');
	const [posVersion, setPosVersion] = createSignal(0);
	const [flipped, setFlipped] = createSignal(false);
	const [selectedSq, setSelectedSq] = createSignal<Square | null>(null);
	const [hintArrow, setHintArrow] = createSignal<BoardArrow | null>(null);
	const [hintBusy, setHintBusy] = createSignal(false);
	const [statusMsg, setStatusMsg] = createSignal<string>('Cargá un FEN/PGN o elegí un módulo para empezar.');

	// Lupa / Autopsia state
	const [pgnInput, setPgnInput] = createSignal('');
	const [fenInput, setFenInput] = createSignal('');
	const [plies, setPlies] = createSignal<ParsedPly[]>([]);
	const [plyIndex, setPlyIndex] = createSignal(-1);
	const [scars, setScars] = createSignal<LocalScar[]>([]);
	const [scarNote, setScarNote] = createSignal('');
	const [chessComUser, setChessComUser] = createSignal('');
	const [syncStatus, setSyncStatus] = createSignal('');

	// Drills state
	const [activeEndgame, setActiveEndgame] = createSignal<EndgameDrill | null>(null);
	const [activeTactic, setActiveTactic] = createSignal<TacticDrill | null>(null);
	const [activeOpening, setActiveOpening] = createSignal<OpeningDrill | null>(null);
	const [activeStrategy, setActiveStrategy] = createSignal<StrategyDrill>(STRATEGY_DRILLS[0]);
	const [strategyChoice, setStrategyChoice] = createSignal<number | null>(null);

	// 60s Coordinate Vision drill
	const [visionActive, setVisionActive] = createSignal(false);
	const [visionTarget, setVisionTarget] = createSignal<Square>('e4');
	const [visionScore, setVisionScore] = createSignal(0);
	const [visionTimeLeft, setVisionTimeLeft] = createSignal(60);
	let visionTimer: number | null = null;

	const ensureEngine = () => {
		if (!engine) engine = new StockfishWorkerEngine();
		return engine;
	};

	const saveScars = (next: LocalScar[]) => {
		setScars(next);
		try {
			window.localStorage.setItem(SCARS_KEY, JSON.stringify(next));
		} catch {
			// Ignore storage errors.
		}
	};

	const loadLocalScars = () => {
		try {
			const raw = window.localStorage.getItem(SCARS_KEY);
			setScars(raw ? (JSON.parse(raw) as LocalScar[]) : []);
		} catch {
			setScars([]);
		}
	};

	createEffect(() => {
		const user = authUser();
		if (!user) {
			loadLocalScars();
			return;
		}
		setScars([]);
		void (async () => {
			const res = await apiFetch<ServerScar[]>('/scars');
			if (authUser()?.id !== user.id) return;
			if (res.ok && Array.isArray(res.data)) {
				setScars(res.data.map(mapServerScar));
			} else {
				setStatusMsg('No se pudieron cargar las cicatrices de tu cuenta.');
			}
		})();
	});

	onMount(() => {
		loadLocalScars();

		const onKeyDown = (e: KeyboardEvent) => {
			const target = e.target as HTMLElement | null;
			if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
			if (plies().length === 0) return;
			if (e.key === 'ArrowLeft') {
				e.preventDefault();
				jumpToPly(Math.max(-1, plyIndex() - 1));
			} else if (e.key === 'ArrowRight') {
				e.preventDefault();
				jumpToPly(Math.min(plies().length - 1, plyIndex() + 1));
			} else if (e.key === 'Home') {
				e.preventDefault();
				jumpToPly(-1);
			} else if (e.key === 'End') {
				e.preventDefault();
				jumpToPly(plies().length - 1);
			}
		};
		window.addEventListener('keydown', onKeyDown);
		onCleanup(() => {
			window.removeEventListener('keydown', onKeyDown);
			if (visionTimer !== null) window.clearInterval(visionTimer);
			engine?.dispose();
		});
	});

	const boardState = createMemo(() => {
		posVersion();
		return {
			board: chess.board(),
			turn: chess.turn(),
			fen: chess.fen(),
			isCheckmate: chess.isCheckmate(),
			isDraw: chess.isDraw(),
		};
	});

	const legalTargets = createMemo(() => {
		const sq = selectedSq();
		if (!sq || visionActive()) return new Set<Square>();
		return new Set(chess.moves({ square: sq, verbose: true }).map((m) => m.to));
	});

	const loadFenPosition = (fen: string, msg: string) => {
		try {
			chess.load(fen);
			setSelectedSq(null);
			setHintArrow(null);
			setPosVersion((v) => v + 1);
			setStatusMsg(msg);
		} catch {
			setStatusMsg('FEN inválido. Revisá la cadena e intentá de nuevo.');
		}
	};

	const jumpToPly = (idx: number) => {
		const list = plies();
		if (idx < 0) {
			chess.reset();
		} else if (list[idx]) {
			chess.load(list[idx].fenAfter);
		}
		setPlyIndex(idx);
		setSelectedSq(null);
		setHintArrow(null);
		setPosVersion((v) => v + 1);
	};

	const handleLoadPgn = () => {
		try {
			const parsed = parsePgnWithClocks(pgnInput());
			if (parsed.length === 0) {
				setStatusMsg('El PGN no contiene jugadas válidas.');
				return;
			}
			setPlies(parsed);
			jumpToPly(parsed.length - 1);
			const rushCount = parsed.filter((p) => p.isRush).length;
			setStatusMsg(
				`PGN cargado (${parsed.length} medias jugadas${rushCount > 0 ? ` · ${rushCount} jugadas apuradas detectadas` : ''}). Usá ← y → para recorrer.`,
			);
		} catch {
			setStatusMsg('No se pudo parsear el PGN. Pegá un PGN estándar de Chess.com o Lichess.');
		}
	};

	const handleCopy = async (text: string, label: string) => {
		try {
			await navigator.clipboard.writeText(text);
			setStatusMsg(`${label} copiado al portapapeles.`);
		} catch {
			setStatusMsg(`No se pudo copiar el ${label}.`);
		}
	};

	const requestHint = async () => {
		setHintBusy(true);
		try {
			const sf = ensureEngine();
			const res = await sf.computeMove(chess.fen(), getRivalById('kasparov'));
			const from = res.move.slice(0, 2) as Square;
			const to = res.move.slice(2, 4) as Square;
			setHintArrow({ from, to, color: 'green' });
			setStatusMsg(`Sugerencia de Stockfish: ${from} → ${to}`);
		} catch {
			setStatusMsg('Stockfish no pudo calcular la pista en esta posición.');
		} finally {
			setHintBusy(false);
		}
	};

	const saveCurrentAsScar = async () => {
		const fen = chess.fen();
		let bestMoveUci = hintArrow() ? `${hintArrow()!.from}${hintArrow()!.to}` : '';
		if (!bestMoveUci) {
			try {
				const res = await ensureEngine().computeMove(fen, getRivalById('kasparov'));
				bestMoveUci = res.move;
			} catch {
				bestMoveUci = 'e2e4';
			}
		}
		const currentPly = plyIndex() >= 0 ? plies()[plyIndex()] : null;
		const note = scarNote().trim() || 'Revisar táctica / amenazas antes de mover.';
		if (authUser()) {
			const res = await apiFetch<ServerScar>('/scars', {
				method: 'POST',
				body: JSON.stringify({
					fen,
					bestMoveUci,
					playedMoveUci: currentPly?.uci ?? '',
					userNote: note,
				}),
			});
			if (res.ok && res.data) {
				setScars([mapServerScar(res.data), ...scars()]);
				setScarNote('');
				setStatusMsg('Cicatriz guardada en tu cuenta.');
			} else {
				setStatusMsg('No se pudo guardar la cicatriz en tu cuenta.');
			}
			return;
		}

		const newScar: LocalScar = {
			id: `scar-${Date.now()}`,
			fen,
			bestMoveUci,
			playedMoveUci: currentPly?.uci ?? '',
			note,
			easeFactor: 2.5,
			intervalDays: 1,
			reps: 0,
			nextReviewAt: new Date().toISOString(),
		};
		saveScars([newScar, ...scars()]);
		setScarNote('');
		setStatusMsg('Cicatriz guardada en tu mazo local (entrá para sincronizar).');
	};

	const handleReviewScar = async (scar: LocalScar, quality: number) => {
		if (authUser()) {
			const res = await apiFetch<ServerScar>(`/scars/${encodeURIComponent(scar.id)}/review`, {
				method: 'PATCH',
				body: JSON.stringify({ quality }),
			});
			if (res.ok && res.data) {
				const mapped = mapServerScar(res.data);
				setScars(scars().map((s) => (s.id === scar.id ? mapped : s)));
				setStatusMsg(`Repaso registrado · próximo repaso en ${mapped.intervalDays} día(s).`);
			} else {
				setStatusMsg('No se pudo registrar el repaso en tu cuenta.');
			}
			return;
		}
		const updated = reviewLocalScar(scar, quality);
		saveScars(scars().map((s) => (s.id === scar.id ? updated : s)));
		setStatusMsg(`Repaso registrado · próximo repaso en ${updated.intervalDays} día(s).`);
	};

	const handleSyncChessCom = async () => {
		const user = chessComUser().trim().toLowerCase();
		if (!user) return;
		setSyncStatus('Consultando últimas partidas en Chess.com…');
		try {
			const now = new Date();
			const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
			const res = await fetch(
				`https://api.chess.com/pub/player/${encodeURIComponent(user)}/games/${now.getUTCFullYear()}/${mm}`,
			);
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const data = (await res.json()) as { games?: Array<{ pgn?: string }> };
			const withPgn = (data.games ?? []).filter((g) => Boolean(g.pgn));
			if (withPgn.length === 0) {
				setSyncStatus('No se encontraron partidas con PGN este mes para ese usuario.');
				return;
			}
			const latest = withPgn[withPgn.length - 1];
			setPgnInput(latest.pgn ?? '');
			setSyncStatus(`Sincronizadas ${withPgn.length} partidas de ${user}. Cargada la última.`);
			handleLoadPgn();
		} catch {
			setSyncStatus('No se pudo conectar con Chess.com (revisá el usuario o pegá el PGN manualmente).');
		}
	};

	const startEndgame = (drill: EndgameDrill) => {
		setActiveEndgame(drill);
		setActiveTactic(null);
		setActiveOpening(null);
		setFlipped(drill.playerColor === 'b');
		loadFenPosition(drill.fen, `Final: ${drill.title} — ${drill.goal}`);
	};

	const startTactic = (drill: TacticDrill) => {
		setActiveTactic(drill);
		setActiveEndgame(null);
		setActiveOpening(null);
		setFlipped(false);
		loadFenPosition(drill.fen, `Táctica (${drill.pattern}): ${drill.title}`);
	};

	const startOpening = (drill: OpeningDrill) => {
		setActiveOpening(drill);
		setActiveEndgame(null);
		setActiveTactic(null);
		setFlipped(drill.color === 'b');
		loadFenPosition(drill.fen, `${drill.name}: ${drill.plan}`);
	};

	const startVisionDrill = () => {
		if (visionTimer !== null) window.clearInterval(visionTimer);
		setVisionActive(true);
		setVisionScore(0);
		setVisionTimeLeft(60);
		setVisionTarget(randomSquare());
		setStatusMsg('Drill de coordenadas activo: hacé clic en la casilla pedida.');
		visionTimer = window.setInterval(() => {
			setVisionTimeLeft((t) => {
				if (t <= 1) {
					if (visionTimer !== null) window.clearInterval(visionTimer);
					setVisionActive(false);
					setStatusMsg(`Tiempo cumplido · Puntaje final: ${visionScore()} casillas.`);
					return 0;
				}
				return t - 1;
			});
		}, 1000);
	};

	const handleSquareClick = async (square: Square) => {
		if (visionActive()) {
			if (square === visionTarget()) {
				setVisionScore((s) => s + 1);
				playChessSound('move', false);
				setVisionTarget(randomSquare());
			} else {
				playChessSound('capture', false);
			}
			return;
		}

		const from = selectedSq();
		if (from && legalTargets().has(square)) {
			try {
				const move = chess.move({ from, to: square, promotion: 'q' });
				setSelectedSq(null);
				setHintArrow(null);
				setPosVersion((v) => v + 1);
				playChessSound(move.captured ? 'capture' : 'move', false);

				const tactic = activeTactic();
				if (tactic) {
					const uci = `${move.from}${move.to}${move.promotion ?? ''}`;
					if (uci === tactic.solutionUci) {
						setStatusMsg(`¡Exacto! Resolviste "${tactic.title}" (${tactic.pattern}).`);
					} else {
						setStatusMsg(`No era la más precisa. Pista: ${tactic.hint}`);
					}
					return;
				}

				if ((activeEndgame() || activeOpening()) && !chess.isGameOver()) {
					const rival = activeEndgame() ? getRivalById('anand') : getRivalById('morphy');
					try {
						const reply = await ensureEngine().computeMove(chess.fen(), rival);
						const rf = reply.move.slice(0, 2) as Square;
						const rt = reply.move.slice(2, 4) as Square;
						const rp = reply.move.length === 5 ? reply.move[4] : undefined;
						chess.move({ from: rf, to: rt, promotion: rp });
						setPosVersion((v) => v + 1);
						playChessSound('move', false);
						if (chess.isCheckmate()) setStatusMsg('¡Jaque mate!');
						else if (chess.isDraw()) setStatusMsg('Tablas en el tablero.');
					} catch {
						// Ignore transient engine errors.
					}
				}
			} catch {
				setSelectedSq(null);
			}
			return;
		}

		const piece = chess.get(square);
		if (piece && piece.color === chess.turn()) {
			setSelectedSq(square);
		} else {
			setSelectedSq(null);
		}
	};

	const displayRanks = createMemo(() => (flipped() ? [...RANKS].reverse() : [...RANKS]));
	const displayFiles = createMemo(() => (flipped() ? [...FILES].reverse() : [...FILES]));

	return (
		<div class="space-y-6">
			{/* Study mode tabs */}
			<header class="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
				<div>
					<h1 class="font-mincho text-2xl font-semibold tracking-wide sm:text-3xl">
						Taller de estudio<span class="text-aka">.</span>
					</h1>
					<p class="mt-1 font-mono text-[11px] text-muted-foreground">
						{statusMsg()}
					</p>
				</div>
				<nav class="flex flex-wrap gap-1.5 font-mono text-[11px]" aria-label="Modos de estudio">
					<For
						each={[
							{ id: 'lupa' as StudyTab, label: 'Lupa' },
							{ id: 'autopsia' as StudyTab, label: 'Autopsia y Cicatrices' },
							{ id: 'finales' as StudyTab, label: 'Finales' },
							{ id: 'tactica' as StudyTab, label: 'Táctica' },
							{ id: 'planes' as StudyTab, label: 'Aperturas · Estrategia · Visión' },
						]}
					>
						{(item) => (
							<button
								type="button"
								aria-pressed={tab() === item.id}
								onClick={() => {
									setTab(item.id);
									setVisionActive(false);
								}}
								class={`rounded-[3px] border px-3 py-1.5 transition-colors ${
									tab() === item.id
										? 'border-aka bg-aka text-[#fdfbf5] font-semibold'
										: 'border-border bg-card text-muted-foreground hover:border-aka hover:text-foreground'
								}`}
							>
								{item.label}
							</button>
						)}
					</For>
				</nav>
			</header>

			<div class="grid items-start gap-8 lg:grid-cols-[minmax(0,540px)_minmax(0,1fr)]">
				{/* Interactive study board */}
				<section class="space-y-3" aria-label="Tablero de estudio">
					<Show when={visionActive()}>
						<div class="flex items-center justify-between border border-aka bg-card px-4 py-3 font-mono">
							<span class="text-xs text-muted-foreground uppercase">Hacé clic en:</span>
							<span class="text-2xl font-bold text-aka">{visionTarget()}</span>
							<span class="text-xs text-foreground">
								{visionScore()} pts · {visionTimeLeft()}s
							</span>
						</div>
					</Show>

					<div class="relative">
						<div
							role="grid"
							aria-label="Tablero de estudio"
							class="grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden border border-border shadow-md"
						>
							<For each={displayRanks()}>
								{(rank, rankIdx) => (
									<For each={displayFiles()}>
										{(file, fileIdx) => {
											const square = `${file}${rank}` as Square;
											const rIdx = RANKS.indexOf(rank);
											const fIdx = FILES.indexOf(file);
											const isDark = (rIdx + fIdx) % 2 === 1;
											const piece = () => boardState().board[rIdx][fIdx];
											const isSel = () => selectedSq() === square;
											const isLegal = () => legalTargets().has(square);

											return (
												<button
													type="button"
													role="gridcell"
													onClick={() => void handleSquareClick(square)}
													class={`relative flex items-center justify-center ${
														isDark ? 'bg-[#a07c4e]' : 'bg-[#e9dcc0]'
													} ${isSel() ? 'shadow-[inset_0_0_0_3px_var(--aka)]' : ''}`}
												>
													<Show when={!visionActive() && fileIdx() === 0}>
														<span class={`pointer-events-none absolute top-0.5 left-1 font-mono text-[9px] ${isDark ? 'text-[#e9dcc0]/80' : 'text-[#6e5425]'}`}>
															{rank}
														</span>
													</Show>
													<Show when={!visionActive() && rankIdx() === 7}>
														<span class={`pointer-events-none absolute right-1 bottom-0.5 font-mono text-[9px] ${isDark ? 'text-[#e9dcc0]/80' : 'text-[#6e5425]'}`}>
															{file}
														</span>
													</Show>
													<Show when={piece()}>
														{(p) => <ChessPiece type={p().type} color={p().color} />}
													</Show>
													<Show when={isLegal()}>
														<span class="pointer-events-none z-20 size-[28%] rounded-full bg-[#14110d]/28" />
													</Show>
												</button>
											);
										}}
									</For>
								)}
							</For>
						</div>

						<Show when={hintArrow()}>
							{(arrow) => {
								const geom = () => computeArrowGeometry(arrow().from, arrow().to, flipped());
								return (
									<Show when={geom()}>
										{(g) => (
											<svg viewBox="0 0 800 800" class="pointer-events-none absolute inset-0 z-30 size-full">
												<line
													x1={g().x1}
													y1={g().y1}
													x2={g().x2}
													y2={g().y2}
													stroke={ANNOTATION_FILLS[arrow().color].arrow}
													stroke-width="18"
													stroke-linecap="round"
												/>
												<polygon points={g().headPoints} fill={ANNOTATION_FILLS[arrow().color].arrow} />
											</svg>
										)}
									</Show>
								);
							}}
						</Show>
					</div>

					{/* Quick board controls */}
					<div class="flex flex-wrap items-center gap-2 font-mono text-[11px]">
						<button
							type="button"
							onClick={() => void requestHint()}
							disabled={hintBusy()}
							class="rounded-[3px] border border-aka bg-aka/10 px-3 py-1.5 text-aka hover:bg-aka hover:text-[#fdfbf5]"
						>
							{hintBusy() ? 'Calculando…' : 'Pedir pista (Stockfish)'}
						</button>
						<button
							type="button"
							onClick={() => setFlipped((f) => !f)}
							class="rounded-[3px] border border-border bg-card px-3 py-1.5 text-muted-foreground hover:border-aka hover:text-foreground"
						>
							Voltear
						</button>
						<button
							type="button"
							onClick={() => void handleCopy(boardState().fen, 'FEN')}
							class="rounded-[3px] border border-border bg-card px-3 py-1.5 text-muted-foreground hover:border-aka hover:text-foreground"
						>
							Copiar FEN
						</button>
						<button
							type="button"
							onClick={() => void handleCopy(chess.pgn(), 'PGN')}
							class="rounded-[3px] border border-border bg-card px-3 py-1.5 text-muted-foreground hover:border-aka hover:text-foreground"
						>
							Copiar PGN
						</button>
					</div>
				</section>

				{/* Right panel per tab */}
				<aside class="space-y-4 border border-border bg-card p-5">
					<Show when={tab() === 'lupa'}>
						<div class="space-y-4">
							<h2 class="font-mincho text-lg font-semibold">Lupa · Análisis libre</h2>
							<div class="space-y-2">
								<label class="block font-mono text-[10.5px] text-muted-foreground uppercase">
									Cargar PGN
									<textarea
										rows={4}
										value={pgnInput()}
										onInput={(e) => setPgnInput(e.currentTarget.value)}
										placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5 ..."
										class="mt-1 w-full rounded-[3px] border border-border bg-background p-2 font-mono text-xs text-foreground"
									/>
								</label>
								<button
									type="button"
									onClick={handleLoadPgn}
									class="rounded-[3px] bg-foreground px-3.5 py-1.5 font-mono text-[11px] font-semibold text-background hover:bg-aka hover:text-[#fdfbf5]"
								>
									Cargar PGN
								</button>
							</div>

							<div class="flex gap-2">
								<input
									type="text"
									value={fenInput()}
									onInput={(e) => setFenInput(e.currentTarget.value)}
									placeholder="Pegar FEN…"
									class="flex-1 rounded-[3px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground"
								/>
								<button
									type="button"
									onClick={() => loadFenPosition(fenInput(), 'Posición FEN cargada.')}
									class="rounded-[3px] border border-border px-3 py-1.5 font-mono text-[11px] hover:border-aka"
								>
									Cargar FEN
								</button>
							</div>

							<Show when={plies().length > 0}>
								<div class="space-y-2 border-t border-border pt-3">
									<div class="flex items-center justify-between font-mono text-[11px]">
										<span>Jugada {plyIndex() + 1} / {plies().length}</span>
										<div class="flex gap-1">
											<button type="button" onClick={() => jumpToPly(-1)} class="border border-border px-2 py-0.5">⏮</button>
											<button type="button" onClick={() => jumpToPly(Math.max(-1, plyIndex() - 1))} class="border border-border px-2 py-0.5">←</button>
											<button type="button" onClick={() => jumpToPly(Math.min(plies().length - 1, plyIndex() + 1))} class="border border-border px-2 py-0.5">→</button>
											<button type="button" onClick={() => jumpToPly(plies().length - 1)} class="border border-border px-2 py-0.5">⏭</button>
										</div>
									</div>
									<div class="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto font-mono text-xs">
										<For each={plies()}>
											{(p, idx) => (
												<button
													type="button"
													onClick={() => jumpToPly(idx())}
													class={`rounded-[2px] px-1.5 py-0.5 ${
														plyIndex() === idx()
															? 'bg-aka text-[#fdfbf5]'
															: p.isRush
																? 'border border-aka/50 text-aka'
																: 'bg-secondary/60 text-foreground'
													}`}
													title={p.isRush ? `Jugada apurada (${p.spentSec}s)` : undefined}
												>
													{p.color === 'w' ? `${Math.ceil(p.ply / 2)}.` : ''}{p.san}
												</button>
											)}
										</For>
									</div>
								</div>
							</Show>
						</div>
					</Show>

					<Show when={tab() === 'autopsia'}>
						<div class="space-y-4">
							<h2 class="font-mincho text-lg font-semibold">Autopsia y Mazo de Cicatrices</h2>
							<div class="space-y-2 border-b border-border pb-4">
								<p class="font-mono text-[10.5px] text-muted-foreground uppercase">
									Sincronizar desde Chess.com (API pública)
								</p>
								<div class="flex gap-2">
									<input
										type="text"
										value={chessComUser()}
										onInput={(e) => setChessComUser(e.currentTarget.value)}
										placeholder="Tu usuario de Chess.com"
										class="flex-1 rounded-[3px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs"
									/>
									<button
										type="button"
										onClick={() => void handleSyncChessCom()}
										class="rounded-[3px] bg-aka px-3 py-1.5 font-mono text-[11px] font-semibold text-[#fdfbf5]"
									>
										Sincronizar
									</button>
								</div>
								<Show when={syncStatus()}>
									<p class="font-mono text-[11px] text-muted-foreground">{syncStatus()}</p>
								</Show>
							</div>

							<div class="space-y-2 border-b border-border pb-4">
								<p class="font-mono text-[10.5px] text-muted-foreground uppercase">
									Guardar posición actual como cicatriz
								</p>
								<input
									type="text"
									value={scarNote()}
									onInput={(e) => setScarNote(e.currentTarget.value)}
									placeholder="¿Qué no viste? (ej. colgué el caballo por apuro)"
									class="w-full rounded-[3px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs"
								/>
								<button
									type="button"
									onClick={() => void saveCurrentAsScar()}
									class="rounded-[3px] border border-aka px-3 py-1.5 font-mono text-[11px] text-aka hover:bg-aka hover:text-[#fdfbf5]"
								>
									Guardar en Mazo de Cicatrices
								</button>
							</div>

							<div class="space-y-2">
								<p class="font-mono text-[10.5px] text-muted-foreground uppercase">
									Tus cicatrices ({scars().length})
								</p>
								<For each={scars()}>
									{(scar) => (
										<div class="space-y-2 rounded-[3px] border border-border bg-background/50 p-3 font-mono text-xs">
											<p class="text-foreground">{scar.note}</p>
											<p class="text-[10px] text-muted-foreground">
												Intervalo: {scar.intervalDays}d · Reps: {scar.reps}
											</p>
											<div class="flex flex-wrap gap-1.5">
												<button
													type="button"
													onClick={() => loadFenPosition(scar.fen, `Repasando cicatriz: ${scar.note}`)}
													class="border border-border px-2 py-0.5 hover:border-aka"
												>
													Cargar
												</button>
												<button type="button" onClick={() => handleReviewScar(scar, 1)} class="border border-border px-2 py-0.5 text-aka">Olvidé</button>
												<button type="button" onClick={() => handleReviewScar(scar, 4)} class="border border-border px-2 py-0.5">Bien</button>
												<button type="button" onClick={() => handleReviewScar(scar, 5)} class="border border-border px-2 py-0.5">Fácil</button>
											</div>
										</div>
									)}
								</For>
							</div>
						</div>
					</Show>

					<Show when={tab() === 'finales'}>
						<div class="space-y-3">
							<h2 class="font-mincho text-lg font-semibold">Finales esenciales vs Stockfish</h2>
							<For each={ENDGAME_DRILLS}>
								{(drill) => (
									<button
										type="button"
										onClick={() => startEndgame(drill)}
										class="block w-full rounded-[3px] border border-border bg-background/40 p-3 text-left transition-colors hover:border-aka"
									>
										<p class="font-mincho text-sm font-semibold text-foreground">{drill.title}</p>
										<p class="mt-0.5 text-xs text-muted-foreground">{drill.goal}</p>
										<p class="mt-1 font-mono text-[10.5px] text-aka/90">Idea: {drill.tip}</p>
									</button>
								)}
							</For>
						</div>
					</Show>

					<Show when={tab() === 'tactica'}>
						<div class="space-y-3">
							<h2 class="font-mincho text-lg font-semibold">Táctica por patrones</h2>
							<For each={TACTIC_DRILLS}>
								{(drill) => (
									<button
										type="button"
										onClick={() => startTactic(drill)}
										class="block w-full rounded-[3px] border border-border bg-background/40 p-3 text-left transition-colors hover:border-aka"
									>
										<span class="font-mono text-[10px] tracking-[0.16em] text-aka uppercase">
											{drill.pattern}
										</span>
										<p class="mt-0.5 font-mincho text-sm font-semibold text-foreground">{drill.title}</p>
									</button>
								)}
							</For>
						</div>
					</Show>

					<Show when={tab() === 'planes'}>
						<div class="space-y-5">
							<div class="space-y-2">
								<h2 class="font-mincho text-lg font-semibold">Aperturas (950–1300 Elo)</h2>
								<For each={OPENING_DRILLS}>
									{(op) => (
										<button
											type="button"
											onClick={() => startOpening(op)}
											class="block w-full rounded-[3px] border border-border bg-background/40 p-2.5 text-left hover:border-aka"
										>
											<p class="font-mincho text-sm font-semibold">{op.name}</p>
											<p class="text-xs text-muted-foreground">{op.plan}</p>
										</button>
									)}
								</For>
							</div>

							<div class="space-y-2 border-t border-border pt-4">
								<h3 class="font-mincho text-base font-semibold">Estrategia · Elegí el plan</h3>
								<div class="flex gap-2">
									<For each={STRATEGY_DRILLS}>
										{(st) => (
											<button
												type="button"
												onClick={() => {
													setActiveStrategy(st);
													setStrategyChoice(null);
													loadFenPosition(st.fen, `Estrategia: ${st.title}`);
												}}
												class="border border-border px-2 py-1 font-mono text-[10.5px] hover:border-aka"
											>
												{st.title}
											</button>
										)}
									</For>
								</div>
								<p class="text-xs text-foreground">{activeStrategy().question}</p>
								<div class="space-y-1.5">
									<For each={activeStrategy().options}>
										{(opt, idx) => (
											<button
												type="button"
												onClick={() => setStrategyChoice(idx())}
												class={`block w-full rounded-[3px] border p-2 text-left text-xs ${
													strategyChoice() === idx()
														? idx() === activeStrategy().correctIndex
															? 'border-emerald-500 bg-emerald-500/10'
															: 'border-aka bg-aka/10'
														: 'border-border hover:border-muted-foreground'
												}`}
											>
												{opt}
											</button>
										)}
									</For>
								</div>
								<Show when={strategyChoice() !== null}>
									<p class="text-xs text-muted-foreground">{activeStrategy().explanation}</p>
								</Show>
							</div>

							<div class="space-y-2 border-t border-border pt-4">
								<h3 class="font-mincho text-base font-semibold">Visión de tablero (60 s)</h3>
								<p class="text-xs text-muted-foreground">
									Entrená reconocimiento instantáneo de coordenadas sin contar letras.
								</p>
								<button
									type="button"
									onClick={startVisionDrill}
									class="rounded-[3px] bg-aka px-3.5 py-1.5 font-mono text-[11px] font-semibold text-[#fdfbf5]"
								>
									Iniciar drill de 60 s
								</button>
							</div>
						</div>
					</Show>
				</aside>
			</div>
		</div>
	);
};
