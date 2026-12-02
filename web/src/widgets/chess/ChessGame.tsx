import { Chess, type Move, type Square } from 'chess.js';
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
	toggleArrow,
	toggleSquareMark,
	type AnnotationColor,
	type BoardArrow,
	type SquareMark,
} from '../../features/chess/annotations';
import {
	DEFAULT_TIME_CONTROL_ID,
	TIME_CONTROLS,
	evalToWhitePercent,
	formatClockMs,
	formatMoveDurationMs,
	getTimeControlById,
	type TimeControlId,
} from '../../features/chess/clock';
import {
	classifyMoveEvent,
	pickCommentary,
	type CommentaryEvent,
} from '../../features/chess/commentary';
import { detectOpeningName, toSpanishSan } from '../../features/chess/openings';
import {
	DEFAULT_RIVAL_ID,
	RIVALS,
	RIVAL_CATEGORIES,
	getRivalById,
	type ChessRival,
	type RivalCategory,
	type RivalId,
} from '../../features/chess/rivals';
import { playChessSound } from '../../features/chess/sound';
import { StockfishWorkerEngine } from '../../features/chess/uci';
import {
	ChessPiece,
	ChessSilhouette,
	type PieceColor,
	type PieceType,
} from './ChessPieces';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;
const SESSION_KEY = 'devlog_chess_session_v1';
const PLAYER_NAME_KEY = 'devlog_chess_player_name_v1';
const DEFEATED_RIVALS_KEY = 'gambit_defeated_rivals_v1';

const PIECE_VALUES: Record<PieceType, number> = {
	p: 1,
	n: 3,
	b: 3,
	r: 5,
	q: 9,
	k: 0,
};

type SideChoice = 'w' | 'b' | 'random';

interface NotebookEntry {
	ply: number;
	san: string;
	spanishSan: string;
	color: PieceColor;
	durationMs: number;
	mended?: boolean;
}

interface PendingPromotion {
	from: Square;
	to: Square;
	color: PieceColor;
}

interface SessionRecord {
	wins: number;
	losses: number;
	draws: number;
	games: number;
}

interface ManualEnd {
	stamp: string;
	title: string;
	playerWon: boolean;
}

function loadSessionRecord(): SessionRecord {
	try {
		const raw = window.sessionStorage.getItem(SESSION_KEY);
		if (!raw) return { wins: 0, losses: 0, draws: 0, games: 0 };
		const parsed = JSON.parse(raw) as Partial<SessionRecord>;
		return {
			wins: Number(parsed.wins) || 0,
			losses: Number(parsed.losses) || 0,
			draws: Number(parsed.draws) || 0,
			games: Number(parsed.games) || 0,
		};
	} catch {
		return { wins: 0, losses: 0, draws: 0, games: 0 };
	}
}

function saveSessionRecord(record: SessionRecord): void {
	try {
		window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(record));
	} catch {
		// Ignore storage quota/privacy failures.
	}
}

function getFallbackMove(game: Chess): string | null {
	const moves = game.moves({ verbose: true });
	if (moves.length === 0) return null;
	const tactical = moves.filter((m) => m.captured || m.san.includes('+'));
	const pool = tactical.length > 0 ? tactical : moves;
	const picked = pool[Math.floor(Math.random() * pool.length)];
	return `${picked.from}${picked.to}${picked.promotion ?? ''}`;
}

export const ChessGame: Component = () => {
	const chess = new Chess();
	let engine: StockfishWorkerEngine | null = null;
	let requestToken = 0;
	let turnStartedAt = Date.now();
	let clockInterval: number | null = null;
	let lastTickAt = Date.now();
	let resultRecorded = false;

	// Screen & setup state (Phase 1: MK selector)
	const [screen, setScreen] = createSignal<'select' | 'play'>('select');
	const [rivalId, setRivalId] = createSignal<RivalId>(DEFAULT_RIVAL_ID);
	const [rivalCategory, setRivalCategory] = createSignal<'all' | RivalCategory>('all');
	const [hoveredRivalId, setHoveredRivalId] = createSignal<RivalId | null>(null);
	const [sideChoice, setSideChoice] = createSignal<SideChoice>('w');
	const [timeControlId, setTimeControlId] = createSignal<TimeControlId>(DEFAULT_TIME_CONTROL_ID);
	const [playerName, setPlayerName] = createSignal<string>('');
	const [defeatedRivals, setDefeatedRivals] = createSignal<string[]>([]);
	const [session, setSession] = createSignal<SessionRecord>({ wins: 0, losses: 0, draws: 0, games: 0 });

	// Active game state (Phase 2: 3-column table)
	const [playerColor, setPlayerColor] = createSignal<PieceColor>('w');
	const [flipped, setFlipped] = createSignal(false);
	const [positionVersion, setPositionVersion] = createSignal(0);
	const [selectedSquare, setSelectedSquare] = createSignal<Square | null>(null);
	const [lastMove, setLastMove] = createSignal<{ from: Square; to: Square } | null>(null);
	const [notebook, setNotebook] = createSignal<NotebookEntry[]>([]);
	const [mendCount, setMendCount] = createSignal(0);
	const [pendingMendedFlag, setPendingMendedFlag] = createSignal(false);
	const [pendingPromotion, setPendingPromotion] = createSignal<PendingPromotion | null>(null);
	const [thinking, setThinking] = createSignal(false);
	const [engineMode, setEngineMode] = createSignal<'idle' | 'stockfish' | 'fallback'>('idle');
	const [whiteClockMs, setWhiteClockMs] = createSignal<number | null>(null);
	const [blackClockMs, setBlackClockMs] = createSignal<number | null>(null);
	const [whiteEvalCp, setWhiteEvalCp] = createSignal<number | null>(null);
	const [whiteMateIn, setWhiteMateIn] = createSignal<number | null>(null);
	const [lastBotEvalCp, setLastBotEvalCp] = createSignal<number | null>(null);
	const [manualEnd, setManualEnd] = createSignal<ManualEnd | null>(null);
	const [muted, setMuted] = createSignal(false);
	const [arrows, setArrows] = createSignal<BoardArrow[]>([]);
	const [markedSquares, setMarkedSquares] = createSignal<SquareMark[]>([]);
	const [rightDragStart, setRightDragStart] = createSignal<Square | null>(null);
	const [rightDragHover, setRightDragHover] = createSignal<Square | null>(null);
	const [rightDragColor, setRightDragColor] = createSignal<AnnotationColor>('amber');
	const [glide, setGlide] = createSignal<{
		to: Square;
		dx: number;
		dy: number;
		settled: boolean;
	} | null>(null);
	const [commentary, setCommentary] = createSignal<string>(
		pickCommentary(DEFAULT_RIVAL_ID, 'greeting', 0),
	);
	const [commentaryTick, setCommentaryTick] = createSignal(0);

	const rival = createMemo<ChessRival>(() => getRivalById(rivalId()));
	const previewRival = createMemo<ChessRival>(() => getRivalById(hoveredRivalId() ?? rivalId()));
	const filteredRivals = createMemo(() =>
		rivalCategory() === 'all'
			? RIVALS
			: RIVALS.filter((r) => r.category === rivalCategory()),
	);
	const timeControl = createMemo(() => getTimeControlById(timeControlId()));
	const botColor = createMemo<PieceColor>(() => (playerColor() === 'w' ? 'b' : 'w'));
	const playerDisplayName = createMemo(() => playerName().trim() || 'Vos');

	const ensureEngine = () => {
		if (!engine) {
			engine = new StockfishWorkerEngine();
		}
		return engine;
	};

	const stopClock = () => {
		if (clockInterval !== null) {
			window.clearInterval(clockInterval);
			clockInterval = null;
		}
	};

	const recordSessionOutcome = (outcome: 'win' | 'loss' | 'draw') => {
		if (resultRecorded) return;
		resultRecorded = true;
		setSession((prev) => {
			const next: SessionRecord = {
				wins: prev.wins + (outcome === 'win' ? 1 : 0),
				losses: prev.losses + (outcome === 'loss' ? 1 : 0),
				draws: prev.draws + (outcome === 'draw' ? 1 : 0),
				games: prev.games,
			};
			saveSessionRecord(next);
			return next;
		});
		if (outcome === 'win') {
			const beaten = rivalId();
			setDefeatedRivals((prev) => {
				if (prev.includes(beaten)) return prev;
				const next = [...prev, beaten];
				try {
					window.localStorage.setItem(DEFEATED_RIVALS_KEY, JSON.stringify(next));
				} catch {
					// Ignore storage errors.
				}
				return next;
			});
		}
	};

	const startClockTicker = () => {
		stopClock();
		if (timeControl().initialSeconds === null) return;
		lastTickAt = Date.now();
		clockInterval = window.setInterval(() => {
			if (screen() !== 'play' || manualEnd() || chess.isGameOver()) {
				stopClock();
				return;
			}
			// Don't tick until the first move is played (unless bot opens as White).
			if (notebook().length === 0 && playerColor() === 'w') {
				lastTickAt = Date.now();
				return;
			}
			const now = Date.now();
			const dt = now - lastTickAt;
			lastTickAt = now;
			const activeTurn = chess.turn();
			if (activeTurn === 'w') {
				const remaining = (whiteClockMs() ?? 0) - dt;
				if (remaining <= 0) {
					setWhiteClockMs(0);
					handleTimeout('w');
				} else {
					setWhiteClockMs(remaining);
				}
			} else {
				const remaining = (blackClockMs() ?? 0) - dt;
				if (remaining <= 0) {
					setBlackClockMs(0);
					handleTimeout('b');
				} else {
					setBlackClockMs(remaining);
				}
			}
		}, 200);
	};

	const handleTimeout = (flaggedColor: PieceColor) => {
		stopClock();
		requestToken += 1;
		engine?.stop();
		setThinking(false);
		const playerWon = flaggedColor !== playerColor();
		setManualEnd({
			stamp: 'TIEMPO',
			title: playerWon ? `${rival().shortName} se quedó sin tiempo` : 'Se agotó tu reloj',
			playerWon,
		});
		recordSessionOutcome(playerWon ? 'win' : 'loss');
		say(playerWon ? 'player_win' : 'bot_win');
	};

	onMount(() => {
		setSession(loadSessionRecord());
		try {
			const savedName = window.localStorage.getItem(PLAYER_NAME_KEY);
			if (savedName) {
				setPlayerName(savedName.slice(0, 24));
			}
			const savedDefeated = window.localStorage.getItem(DEFEATED_RIVALS_KEY);
			if (savedDefeated) {
				const parsed = JSON.parse(savedDefeated);
				if (Array.isArray(parsed)) setDefeatedRivals(parsed.filter((x) => typeof x === 'string'));
			}
		} catch {
			// Ignore storage failures.
		}

		const onKeyDown = (e: KeyboardEvent) => {
			if (e.metaKey || e.ctrlKey || e.altKey) return;
			const target = e.target as HTMLElement | null;
			if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

			if (screen() === 'select') {
				if (e.key === 'Enter') {
					e.preventDefault();
					launchMatch();
				}
				return;
			}

			const key = e.key.toLowerCase();
			if (key === 'd') {
				e.preventDefault();
				handleUndoKintsugi();
			} else if (key === 'f') {
				e.preventDefault();
				setFlipped((f) => !f);
			} else if (e.key === 'Escape') {
				e.preventDefault();
				if (pendingPromotion()) {
					setPendingPromotion(null);
				} else if (gameResult()) {
					returnToSelect();
				} else {
					handleResign();
				}
			}
		};

		window.addEventListener('keydown', onKeyDown);
		const onWindowMouseUp = (e: MouseEvent) => {
			if (e.button === 2 && rightDragStart()) {
				setRightDragStart(null);
				setRightDragHover(null);
			}
		};
		window.addEventListener('mouseup', onWindowMouseUp);
		onCleanup(() => {
			window.removeEventListener('keydown', onKeyDown);
			window.removeEventListener('mouseup', onWindowMouseUp);
		});
	});

	onCleanup(() => {
		stopClock();
		requestToken += 1;
		engine?.dispose();
		engine = null;
	});

	const boardState = createMemo(() => {
		positionVersion();
		return {
			board: chess.board(),
			turn: chess.turn(),
			inCheck: chess.inCheck(),
			isCheckmate: chess.isCheckmate(),
			isDraw: chess.isDraw(),
			isGameOver: chess.isGameOver(),
		};
	});

	const gameResult = createMemo<ManualEnd | null>(() => {
		const forced = manualEnd();
		if (forced) return forced;
		const state = boardState();
		if (!state.isGameOver) return null;
		if (state.isCheckmate) {
			const winner: PieceColor = state.turn === 'w' ? 'b' : 'w';
			const playerWon = winner === playerColor();
			return {
				stamp: 'MATE',
				title: playerWon ? 'Victoria en el tablero' : `${rival().shortName} cierra la partida`,
				playerWon,
			};
		}
		return {
			stamp: 'TABLAS',
			title: 'Equilibrio final · tablas',
			playerWon: false,
		};
	});

	const isFinished = createMemo(() => gameResult() !== null);
	let savedCurrentGame = false;

	createEffect(() => {
		const result = gameResult();
		if (!result || savedCurrentGame || !authUser()) return;
		if (chess.history().length === 0) return;
		savedCurrentGame = true;

		const pgnResult =
			result.stamp === 'TABLAS'
				? '1/2-1/2'
				: result.playerWon
					? playerColor() === 'w'
						? '1-0'
						: '0-1'
					: playerColor() === 'w'
						? '0-1'
						: '1-0';

		void apiFetch('/games', {
			method: 'POST',
			body: JSON.stringify({
				source: 'gambit',
				pgn: chess.pgn(),
				result: pgnResult,
				playerColor: playerColor(),
				timeControl: timeControl().label,
				opponentName: rival().name,
				opponentElo: rival().elo,
				playedAt: new Date().toISOString(),
			}),
		});
	});

	const legalTargets = createMemo(() => {
		const sq = selectedSquare();
		if (!sq || thinking() || isFinished()) return new Map<Square, Move>();
		if (boardState().turn !== playerColor()) return new Map<Square, Move>();
		const moves = chess.moves({ square: sq, verbose: true });
		const map = new Map<Square, Move>();
		for (const m of moves) {
			map.set(m.to, m);
		}
		return map;
	});

	const checkedKingSquare = createMemo<Square | null>(() => {
		const state = boardState();
		if (!state.inCheck) return null;
		for (let r = 0; r < 8; r++) {
			for (let f = 0; f < 8; f++) {
				const cell = state.board[r][f];
				if (cell && cell.type === 'k' && cell.color === state.turn) {
					return cell.square;
				}
			}
		}
		return null;
	});

	const capturedSummary = createMemo(() => {
		const state = boardState();
		const initial: Record<PieceColor, Record<PieceType, number>> = {
			w: { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 },
			b: { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 },
		};
		const remaining: Record<PieceColor, Record<PieceType, number>> = {
			w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
			b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
		};

		for (const row of state.board) {
			for (const cell of row) {
				if (cell) remaining[cell.color][cell.type] += 1;
			}
		}

		const capturedByWhite: PieceType[] = [];
		const capturedByBlack: PieceType[] = [];
		let whiteScore = 0;
		let blackScore = 0;

		const order: PieceType[] = ['q', 'r', 'b', 'n', 'p'];
		for (const t of order) {
			const missingBlack = Math.max(0, initial.b[t] - remaining.b[t]);
			for (let i = 0; i < missingBlack; i++) capturedByWhite.push(t);
			const missingWhite = Math.max(0, initial.w[t] - remaining.w[t]);
			for (let i = 0; i < missingWhite; i++) capturedByBlack.push(t);
			whiteScore += remaining.w[t] * PIECE_VALUES[t];
			blackScore += remaining.b[t] * PIECE_VALUES[t];
		}

		return {
			capturedByWhite,
			capturedByBlack,
			diff: whiteScore - blackScore,
		};
	});

	const movePairs = createMemo(() => {
		const entries = notebook();
		const pairs: Array<{
			number: number;
			white?: NotebookEntry;
			black?: NotebookEntry;
		}> = [];
		for (let i = 0; i < entries.length; i += 2) {
			pairs.push({
				number: Math.floor(i / 2) + 1,
				white: entries[i],
				black: entries[i + 1],
			});
		}
		return pairs;
	});

	const openingName = createMemo(() =>
		detectOpeningName(notebook().map((entry) => entry.san)),
	);

	const evalWhitePercent = createMemo(() =>
		evalToWhitePercent(whiteEvalCp(), whiteMateIn()),
	);

	const nextRival = createMemo<ChessRival | null>(() => {
		const idx = RIVALS.findIndex((r) => r.id === rivalId());
		return idx >= 0 && idx < RIVALS.length - 1 ? RIVALS[idx + 1] : null;
	});

	const canMend = createMemo(
		() =>
			!isFinished() &&
			notebook().length > 0 &&
			!(playerColor() === 'b' && notebook().length <= 1),
	);

	const clearAnnotations = () => {
		if (arrows().length > 0) setArrows([]);
		if (markedSquares().length > 0) setMarkedSquares([]);
		setRightDragStart(null);
		setRightDragHover(null);
	};

	const pickAnnotationColor = (e: MouseEvent, isArrow: boolean): AnnotationColor => {
		if (e.shiftKey) return 'green';
		if (e.altKey) return 'blue';
		return isArrow ? 'amber' : 'aka';
	};

	const handleRightMouseDown = (square: Square, e: MouseEvent) => {
		if (e.button !== 2) return;
		e.preventDefault();
		setRightDragStart(square);
		setRightDragHover(square);
		setRightDragColor(pickAnnotationColor(e, true));
	};

	const handleRightMouseUp = (square: Square, e: MouseEvent) => {
		if (e.button !== 2) return;
		const start = rightDragStart();
		if (!start) return;
		e.preventDefault();
		e.stopPropagation();

		if (start === square) {
			const markColor = pickAnnotationColor(e, false);
			setMarkedSquares((prev) => toggleSquareMark(prev, square, markColor));
		} else {
			const arrowColor = pickAnnotationColor(e, true);
			setArrows((prev) => toggleArrow(prev, start, square, arrowColor));
		}
		setRightDragStart(null);
		setRightDragHover(null);
	};

	const previewArrow = createMemo<BoardArrow | null>(() => {
		const from = rightDragStart();
		const to = rightDragHover();
		if (!from || !to || from === to) return null;
		return { from, to, color: rightDragColor() };
	});

	const updatePlayerName = (value: string) => {
		const trimmed = value.slice(0, 24);
		setPlayerName(trimmed);
		try {
			window.localStorage.setItem(PLAYER_NAME_KEY, trimmed);
		} catch {
			// Ignore storage failures.
		}
	};

	const say = (event: CommentaryEvent) => {
		const nextTick = commentaryTick() + 1;
		setCommentaryTick(nextTick);
		setCommentary(pickCommentary(rivalId(), event, nextTick));
	};

	const triggerGlide = (from: Square, to: Square) => {
		if (typeof window === 'undefined') return;
		if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
			setGlide(null);
			return;
		}
		const fromCol = displayFiles().indexOf(from[0] as (typeof FILES)[number]);
		const fromRow = displayRanks().indexOf(from[1] as (typeof RANKS)[number]);
		const toCol = displayFiles().indexOf(to[0] as (typeof FILES)[number]);
		const toRow = displayRanks().indexOf(to[1] as (typeof RANKS)[number]);
		if (fromCol < 0 || fromRow < 0 || toCol < 0 || toRow < 0) return;

		const dx = fromCol - toCol;
		const dy = fromRow - toRow;
		setGlide({ to, dx, dy, settled: false });

		window.requestAnimationFrame(() => {
			window.requestAnimationFrame(() => {
				setGlide((prev) => (prev && prev.to === to ? { ...prev, settled: true } : prev));
			});
		});
		window.setTimeout(() => {
			setGlide((prev) => (prev && prev.to === to ? null : prev));
		}, 260);
	};

	const recordMove = (move: Move, mended = false) => {
		const now = Date.now();
		const durationMs = Math.max(300, now - turnStartedAt);
		turnStartedAt = now;

		// Apply Fischer increment if time control has one.
		const incMs = timeControl().incrementSeconds * 1000;
		if (incMs > 0) {
			if (move.color === 'w' && whiteClockMs() !== null) {
				setWhiteClockMs((v) => (v !== null ? v + incMs : null));
			} else if (move.color === 'b' && blackClockMs() !== null) {
				setBlackClockMs((v) => (v !== null ? v + incMs : null));
			}
		}

		setLastMove({ from: move.from, to: move.to });
		triggerGlide(move.from, move.to);

		if (chess.isGameOver()) {
			playChessSound('gameEnd', muted());
		} else if (chess.inCheck()) {
			playChessSound('check', muted());
		} else if (move.isKingsideCastle() || move.isQueensideCastle()) {
			playChessSound('castle', muted());
		} else if (move.captured) {
			playChessSound('capture', muted());
		} else {
			playChessSound('move', muted());
		}

		setNotebook((prev) => [
			...prev,
			{
				ply: prev.length + 1,
				san: move.san,
				spanishSan: toSpanishSan(move.san),
				color: move.color,
				durationMs,
				mended,
			},
		]);
		setPositionVersion((v) => v + 1);
	};

	const triggerBotTurn = async () => {
		if (chess.isGameOver() || manualEnd() || chess.turn() === playerColor()) return;

		const myToken = ++requestToken;
		const activeRival = rival();
		setThinking(true);
		const startedAt = Date.now();

		try {
			const sf = ensureEngine();
			const result = await sf.computeMove(chess.fen(), activeRival);
			if (myToken !== requestToken) return;
			setEngineMode('stockfish');

			const elapsed = Date.now() - startedAt;
			// Natural human cadence: slightly brisker in opening book plies, unhurried in middlegame,
			// and responsive when low on clock so the bot doesn't artificially flag.
			const botRemainingMs = botColor() === 'w' ? whiteClockMs() : blackClockMs();
			const baseDelay =
				botRemainingMs !== null && botRemainingMs < 25_000
					? 450
					: notebook().length < 6
						? Math.round(activeRival.engine.thinkDelayMs * 0.78)
						: Math.round(activeRival.engine.thinkDelayMs * (0.95 + Math.random() * 0.35));
			const waitMs = Math.max(0, baseDelay - elapsed);
			if (waitMs > 0) {
				await new Promise((r) => window.setTimeout(r, waitMs));
			}
			if (myToken !== requestToken) return;

			// Convert Stockfish score (side-to-move = bot) to White perspective for eval bar.
			const botSign = botColor() === 'w' ? 1 : -1;
			if (result.scoreCp !== null) {
				setWhiteEvalCp(result.scoreCp * botSign);
			}
			setWhiteMateIn(result.mateIn !== null ? result.mateIn * botSign : null);

			const prevBotScore = lastBotEvalCp();
			const evalDropForPlayer =
				prevBotScore !== null && result.scoreCp !== null
					? Math.max(0, result.scoreCp - prevBotScore)
					: 0;
			if (result.scoreCp !== null) {
				setLastBotEvalCp(result.scoreCp);
			}

			const from = result.move.slice(0, 2) as Square;
			const to = result.move.slice(2, 4) as Square;
			const promotion = result.move.length === 5 ? (result.move[4] as PieceType) : undefined;

			const applied = chess.move({ from, to, promotion });
			recordMove(applied);

			const event = classifyMoveEvent({
				actor: 'bot',
				isCheckmate: chess.isCheckmate(),
				isDraw: chess.isDraw(),
				isCheck: chess.inCheck(),
				isCapture: Boolean(applied.captured),
				isCastle: applied.isKingsideCastle() || applied.isQueensideCastle(),
				isPromotion: Boolean(applied.promotion),
				moveNumber: chess.moveNumber(),
				evalDropCp: 0,
			});

			if (chess.isCheckmate()) {
				stopClock();
				recordSessionOutcome('loss');
				say('bot_win');
			} else if (chess.isDraw()) {
				stopClock();
				recordSessionOutcome('draw');
				say('draw');
			} else if (event === 'quiet' && evalDropForPlayer >= 220) {
				say('player_blunder');
			} else {
				say(event);
			}
		} catch {
			if (myToken !== requestToken) return;
			setEngineMode('fallback');
			const fallbackUci = getFallbackMove(chess);
			if (fallbackUci) {
				const from = fallbackUci.slice(0, 2) as Square;
				const to = fallbackUci.slice(2, 4) as Square;
				const promotion = fallbackUci.length === 5 ? (fallbackUci[4] as PieceType) : undefined;
				const applied = chess.move({ from, to, promotion });
				recordMove(applied);
				if (chess.isCheckmate()) {
					stopClock();
					recordSessionOutcome('loss');
					say('bot_win');
				} else if (chess.isDraw()) {
					stopClock();
					recordSessionOutcome('draw');
					say('draw');
				} else {
					say(
						classifyMoveEvent({
							actor: 'bot',
							isCheckmate: false,
							isDraw: false,
							isCheck: chess.inCheck(),
							isCapture: Boolean(applied.captured),
							isCastle: applied.isKingsideCastle() || applied.isQueensideCastle(),
							isPromotion: Boolean(applied.promotion),
							moveNumber: chess.moveNumber(),
							evalDropCp: 0,
						}),
					);
				}
			}
		} finally {
			if (myToken === requestToken) {
				setThinking(false);
			}
		}
	};

	const launchMatch = (overrideRivalId?: RivalId) => {
		stopClock();
		requestToken += 1;
		engine?.stop();
		setThinking(false);
		resultRecorded = false;

		const targetRival = overrideRivalId ?? rivalId();
		setRivalId(targetRival);

		const chosenSide = sideChoice();
		const resolvedColor: PieceColor =
			chosenSide === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : chosenSide;
		setPlayerColor(resolvedColor);
		setFlipped(resolvedColor === 'b');

		const tc = timeControl();
		const initialMs = tc.initialSeconds !== null ? tc.initialSeconds * 1000 : null;
		setWhiteClockMs(initialMs);
		setBlackClockMs(initialMs);

		chess.reset();
		setPositionVersion((v) => v + 1);
		setSelectedSquare(null);
		clearAnnotations();
		setLastMove(null);
		setNotebook([]);
		setMendCount(0);
		setPendingMendedFlag(false);
		setPendingPromotion(null);
		setManualEnd(null);
		savedCurrentGame = false;
		setWhiteEvalCp(null);
		setWhiteMateIn(null);
		setLastBotEvalCp(null);
		turnStartedAt = Date.now();

		setSession((prev) => {
			const next = { ...prev, games: prev.games + 1 };
			saveSessionRecord(next);
			return next;
		});

		setCommentary(pickCommentary(targetRival, 'greeting', commentaryTick() + 1));
		setScreen('play');
		startClockTicker();

		if (engine) {
			void engine.newGame(getRivalById(targetRival)).catch(() => {});
		}

		if (resolvedColor === 'b') {
			void triggerBotTurn();
		}
	};

	const returnToSelect = () => {
		stopClock();
		requestToken += 1;
		engine?.stop();
		setThinking(false);
		setPendingPromotion(null);
		setHoveredRivalId(null);
		setScreen('select');
	};

	const executePlayerMove = (from: Square, to: Square, promotion?: PieceType) => {
		try {
			const applied = chess.move({ from, to, promotion });
			const wasMended = pendingMendedFlag();
			setPendingMendedFlag(false);
			setSelectedSquare(null);
			setPendingPromotion(null);
			recordMove(applied, wasMended);

			const event = classifyMoveEvent({
				actor: 'player',
				isCheckmate: chess.isCheckmate(),
				isDraw: chess.isDraw(),
				isCheck: chess.inCheck(),
				isCapture: Boolean(applied.captured),
				isCastle: applied.isKingsideCastle() || applied.isQueensideCastle(),
				isPromotion: Boolean(applied.promotion),
				moveNumber: chess.moveNumber(),
				evalDropCp: 0,
			});

			if (chess.isCheckmate()) {
				stopClock();
				recordSessionOutcome('win');
				say('player_win');
				return;
			}
			if (chess.isDraw()) {
				stopClock();
				recordSessionOutcome('draw');
				say('draw');
				return;
			}

			if (
				event === 'player_check' ||
				event === 'player_capture' ||
				event === 'player_castle' ||
				event === 'promotion'
			) {
				say(event);
			}

			// Let the player's own piece glide settle before the rival begins thinking.
			const myToken = requestToken;
			window.setTimeout(() => {
				if (myToken === requestToken) {
					void triggerBotTurn();
				}
			}, 260);
		} catch {
			setSelectedSquare(null);
		}
	};

	const tryMove = (from: Square, to: Square) => {
		const moves = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
		if (moves.length === 0) return false;

		if (moves.some((m) => m.promotion)) {
			setPendingPromotion({ from, to, color: playerColor() });
			return true;
		}

		executePlayerMove(from, to);
		return true;
	};

	const handleSquareClick = (square: Square) => {
		clearAnnotations();
		if (thinking() || isFinished() || pendingPromotion()) return;
		if (boardState().turn !== playerColor()) return;

		const currentSelected = selectedSquare();
		if (currentSelected === square) {
			setSelectedSquare(null);
			return;
		}

		if (currentSelected && legalTargets().has(square)) {
			tryMove(currentSelected, square);
			return;
		}

		const piece = chess.get(square);
		if (piece && piece.color === playerColor()) {
			setSelectedSquare(square);
		} else {
			setSelectedSquare(null);
		}
	};

	const handleUndoKintsugi = () => {
		if (!canMend()) return;
		clearAnnotations();
		requestToken += 1;
		engine?.stop();
		setThinking(false);
		setPendingPromotion(null);
		setSelectedSquare(null);

		const pliesToUndo = Math.min(chess.turn() === playerColor() ? 2 : 1, notebook().length);
		for (let i = 0; i < pliesToUndo; i++) {
			chess.undo();
		}

		const updatedHistory = chess.history({ verbose: true });
		const last = updatedHistory[updatedHistory.length - 1];
		setLastMove(last ? { from: last.from, to: last.to } : null);
		setNotebook((prev) => prev.slice(0, prev.length - pliesToUndo));
		setPositionVersion((v) => v + 1);
		setMendCount((c) => c + 1);
		setPendingMendedFlag(true);
		setLastBotEvalCp(null);
		turnStartedAt = Date.now();
		say('undo_kintsugi');
	};

	const handleOfferDraw = () => {
		if (isFinished() || notebook().length < 4) {
			setCommentary('Todavía es muy temprano para acordar tablas. Juguemos unas jugadas más.');
			return;
		}
		const botAdvantage = lastBotEvalCp() ?? 0;
		if (botAdvantage <= 80) {
			stopClock();
			requestToken += 1;
			engine?.stop();
			setThinking(false);
			setManualEnd({
				stamp: 'TABLAS',
				title: `Tablas acordadas con ${rival().shortName}`,
				playerWon: false,
			});
			recordSessionOutcome('draw');
			say('draw');
		} else {
			setCommentary('Aún veo tela para cortar en esta posición. Sigamos jugando.');
		}
	};

	const handleResign = () => {
		if (isFinished()) return;
		stopClock();
		requestToken += 1;
		engine?.stop();
		setThinking(false);
		setManualEnd({
			stamp: 'FIN',
			title: `Abandonaste la partida · gana ${rival().shortName}`,
			playerWon: false,
		});
		recordSessionOutcome('loss');
		say('bot_win');
	};

	const displayRanks = createMemo(() => (flipped() ? [...RANKS].reverse() : [...RANKS]));
	const displayFiles = createMemo(() => (flipped() ? [...FILES].reverse() : [...FILES]));

	// Top & bottom clock metadata follow board orientation.
	const topSide = createMemo(() => {
		const topColor: PieceColor = flipped() ? 'w' : 'b';
		const isPlayer = topColor === playerColor();
		const ms = topColor === 'w' ? whiteClockMs() : blackClockMs();
		const isActive = !isFinished() && boardState().turn === topColor;
		return {
			color: topColor,
			isPlayer,
			name: isPlayer ? playerDisplayName() : rival().shortName,
			sub: isPlayer
				? topColor === 'w' ? 'blancas' : 'negras'
				: `${topColor === 'w' ? 'blancas' : 'negras'} · nivel ${rival().level}`,
			piece: isPlayer ? ('p' as PieceType) : rival().piece,
			ms,
			isActive,
			isLow: ms !== null && ms > 0 && ms <= 30_000,
		};
	});

	const bottomSide = createMemo(() => {
		const bottomColor: PieceColor = flipped() ? 'b' : 'w';
		const isPlayer = bottomColor === playerColor();
		const ms = bottomColor === 'w' ? whiteClockMs() : blackClockMs();
		const isActive = !isFinished() && boardState().turn === bottomColor;
		return {
			color: bottomColor,
			isPlayer,
			name: isPlayer ? playerDisplayName() : rival().shortName,
			sub: isPlayer
				? bottomColor === 'w' ? 'blancas' : 'negras'
				: `${bottomColor === 'w' ? 'blancas' : 'negras'} · nivel ${rival().level}`,
			piece: isPlayer ? ('p' as PieceType) : rival().piece,
			ms,
			isActive,
			isLow: ms !== null && ms > 0 && ms <= 30_000,
		};
	});

	const playerCapturedPieces = createMemo(() =>
		playerColor() === 'w' ? capturedSummary().capturedByWhite : capturedSummary().capturedByBlack,
	);
	const rivalCapturedPieces = createMemo(() =>
		playerColor() === 'w' ? capturedSummary().capturedByBlack : capturedSummary().capturedByWhite,
	);

	return (
		<Show
			when={screen() === 'play'}
			fallback={
				/* ============================================================
				   PHASE 1 — MK-STYLE RIVAL SELECTION (06-seleccion-rival.html)
				   ============================================================ */
				<div class="relative space-y-8">
					{/* Header + Session record */}
					<header class="flex flex-wrap items-baseline justify-between gap-4 border-b border-border pb-4">
						<h1 class="font-mincho text-2xl font-semibold tracking-wide sm:text-3xl">
							Elegí tu rival<span class="text-aka">.</span>
						</h1>
						<p class="font-mono text-[11px] tracking-[0.12em] text-muted-foreground uppercase">
							Sesión:{' '}
							<strong class="font-semibold text-foreground">{session().wins} ganadas</strong>
							{' · '}
							{session().losses} {session().losses === 1 ? 'perdida' : 'perdidas'}
							{' · '}
							{session().draws} {session().draws === 1 ? 'tabla' : 'tablas'}
						</p>
					</header>

					{/* Dramatic VS Showcase */}
					<section
						aria-label="Duelo seleccionado"
						class="grid items-stretch gap-4 lg:grid-cols-[1fr_110px_1fr] lg:gap-0"
					>
						{/* Player card */}
						<article class="relative flex min-h-[280px] flex-col overflow-hidden border border-border border-l-4 border-l-muted-foreground bg-card p-6 sm:min-h-[330px] sm:p-8">
							<p class="font-mono text-[10.5px] tracking-[0.26em] text-muted-foreground uppercase">
								Jugador 1 · humano
							</p>
							<label class="mt-3 block max-w-[280px]">
								<span class="sr-only">Tu nombre para la partida</span>
								<input
									type="text"
									maxLength={24}
									value={playerName()}
									onInput={(e) => updatePlayerName(e.currentTarget.value)}
									placeholder="Vos"
									aria-label="Tu nombre para la partida"
									class="w-full border-b border-border/70 bg-transparent pb-1 font-mincho text-4xl font-semibold leading-none text-foreground placeholder:text-foreground/85 transition-colors hover:border-muted-foreground focus:border-aka focus:outline-none sm:text-[44px]"
								/>
								<span class="mt-1 block font-mono text-[9.5px] tracking-[0.14em] text-muted-foreground/75 uppercase">
									Escribí tu nombre (opcional)
								</span>
							</label>
							<p class="mt-1.5 font-mono text-[11.5px] tracking-[0.08em] text-muted-foreground uppercase">
								{sideChoice() === 'w'
									? 'Blancas · piezas hacia arriba'
									: sideChoice() === 'b'
										? 'Negras · piezas hacia arriba'
										: 'Color al azar · sorteo al empezar'}
							</p>
							<p class="mt-4 max-w-md text-[13.5px] leading-relaxed text-muted-foreground">
								Humano real, sin rating. Nivel libre: elegís con quién medirte y con qué ritmo.
							</p>
							<div class="mt-auto flex flex-wrap gap-2 pt-5">
								<span class="rounded-[2px] border border-border px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] text-muted-foreground">
									Local, sin cuenta
								</span>
								<span class="rounded-[2px] border border-border px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] text-muted-foreground">
									Todo en tu navegador
								</span>
							</div>
							<ChessSilhouette
								type="p"
								class="pointer-events-none absolute right-4 bottom-3 h-32 w-auto text-foreground/10 sm:h-36"
							/>
						</article>

						{/* Center VS divider */}
						<div class="flex items-center justify-center gap-4 py-1 lg:flex-col lg:py-0" aria-hidden="true">
							<span class="h-px flex-1 bg-gradient-to-r from-transparent via-border to-transparent lg:h-auto lg:w-px lg:bg-gradient-to-b" />
							<span class="font-mincho text-4xl font-semibold tracking-wider text-aka drop-shadow-[0_0_24px_rgba(217,84,72,0.35)] sm:text-5xl">
								VS
							</span>
							<span class="h-px flex-1 bg-gradient-to-r from-transparent via-border to-transparent lg:h-auto lg:w-px lg:bg-gradient-to-b" />
						</div>

						{/* Previewed / Selected Rival card */}
						<article class="relative flex min-h-[280px] flex-col items-end overflow-hidden border border-border border-r-4 border-r-aka bg-card p-6 text-right sm:min-h-[330px] sm:p-8">
							<p class="font-mono text-[10.5px] tracking-[0.26em] text-muted-foreground uppercase">
								Rival · {previewRival().id === 'santi' ? 'taller' : 'maestro'}
							</p>
							<h2 class="mt-3 font-mincho text-4xl font-semibold leading-none text-foreground sm:text-[44px]">
								{previewRival().shortName}
							</h2>
							<p class="mt-1.5 font-mono text-[11.5px] tracking-[0.08em] text-muted-foreground uppercase">
								{previewRival().elo} ELO · {previewRival().origin}, {previewRival().era}
							</p>
							<p class="mt-4 max-w-md text-[13.5px] leading-relaxed text-muted-foreground">
								{previewRival().bio}
							</p>
							<div
								class="mt-auto flex flex-row-reverse gap-1.5 pt-5"
								role="img"
								aria-label={`Dificultad ${previewRival().difficultyPips} de 5`}
							>
								<For each={[1, 2, 3, 4, 5]}>
									{(pip) => (
										<i
											class={`block h-[5px] w-6 ${
												pip <= previewRival().difficultyPips
													? 'bg-aka'
													: 'bg-muted-foreground/25'
											}`}
										/>
									)}
								</For>
							</div>
							<div class="mt-4 flex flex-wrap justify-end gap-2">
								<span class="rounded-[2px] border border-aka px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] text-aka">
									NIVEL {previewRival().level} · {previewRival().tierLabel}
								</span>
								<span class="rounded-[2px] border border-border px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] text-muted-foreground">
									Responde en {previewRival().responseTempo}
								</span>
							</div>
							<ChessSilhouette
								type={previewRival().piece}
								class="pointer-events-none absolute bottom-3 left-4 h-32 w-auto text-aka/20 sm:h-36"
							/>
						</article>
					</section>

					{/* Roster grid: rivals by category */}
					<section aria-label="Parrilla de rivales">
						<div class="flex flex-wrap items-baseline justify-between gap-2">
							<h2 class="font-mono text-[12px] tracking-[0.26em] text-muted-foreground uppercase">
								Parrilla · {RIVALS.length} rivales
							</h2>
							<span class="font-mono text-[10.5px] text-muted-foreground/80">
								Pasá el cursor para ver la ficha · click para sentarlo en la mesa
							</span>
						</div>

						<div class="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Categorías de rivales">
							<button
								type="button"
								role="tab"
								aria-selected={rivalCategory() === 'all'}
								onClick={() => setRivalCategory('all')}
								class={`rounded-[3px] border px-2.5 py-1 font-mono text-[10.5px] transition-colors ${
									rivalCategory() === 'all'
										? 'border-aka bg-aka text-[#fdfbf5]'
										: 'border-border bg-card/70 text-muted-foreground hover:border-aka hover:text-foreground'
								}`}
							>
								Todos ({RIVALS.length})
							</button>
							<For each={RIVAL_CATEGORIES}>
								{(cat) => {
									const count = RIVALS.filter((r) => r.category === cat.id).length;
									const active = () => rivalCategory() === cat.id;
									return (
										<button
											type="button"
											role="tab"
											aria-selected={active()}
											onClick={() => setRivalCategory(cat.id)}
											class={`rounded-[3px] border px-2.5 py-1 font-mono text-[10.5px] transition-colors ${
												active()
													? 'border-aka bg-aka text-[#fdfbf5]'
													: 'border-border bg-card/70 text-muted-foreground hover:border-aka hover:text-foreground'
											}`}
										>
											{cat.label} · {cat.eloRange} ({count})
										</button>
									);
								}}
							</For>
						</div>

						<div class="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-5" role="group">
							<For each={filteredRivals()}>
								{(item) => {
									const selected = () => item.id === rivalId();
									return (
										<button
											type="button"
											aria-pressed={selected()}
											onMouseEnter={() => setHoveredRivalId(item.id)}
											onMouseLeave={() => setHoveredRivalId(null)}
											onFocus={() => setHoveredRivalId(item.id)}
											onBlur={() => setHoveredRivalId(null)}
											onClick={() => setRivalId(item.id)}
											class={`group relative flex flex-col items-center overflow-hidden border px-2 pt-6 pb-3.5 text-center transition-all duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aka ${
												selected()
													? 'border-aka bg-card shadow-xs'
													: 'border-border bg-card/70 hover:border-muted-foreground hover:bg-card'
											}`}
										>
											<Show when={selected()}>
												<span class="absolute top-0 left-0 bg-aka px-2 py-0.5 font-mono text-[8.5px] font-semibold tracking-[0.18em] text-[#fdfbf5]">
													EN MESA
												</span>
											</Show>
											<Show when={!selected() && defeatedRivals().includes(item.id)}>
												<span
													class="hanko absolute top-1 left-1 px-1 py-0.5 font-mono text-[8px] font-semibold"
													title="Rival vencido"
												>
													✓
												</span>
											</Show>
											<span class="absolute top-0 right-0 px-1.5 py-1 font-mono text-[9px] text-muted-foreground/65">
												N{item.level}
											</span>

											<ChessSilhouette
												type={item.piece}
												class={`mt-1 h-12 w-auto transition-colors ${
													selected()
														? 'text-aka'
														: 'text-muted-foreground group-hover:text-foreground'
												}`}
											/>

											<span class="mt-2.5 font-mincho text-[15px] font-semibold text-foreground">
												{item.shortName}
											</span>
											<span class="mt-0.5 font-mono text-[10px] tracking-[0.08em] text-muted-foreground uppercase">
												{item.elo} · {item.era}
											</span>
											<span class="mt-2.5 flex gap-[3px]" aria-hidden="true">
												<For each={[1, 2, 3, 4, 5]}>
													{(pip) => (
														<i
															class={`block h-[3px] w-2.5 ${
																pip <= item.difficultyPips
																	? 'bg-aka'
																	: 'bg-muted-foreground/25'
															}`}
														/>
													)}
												</For>
											</span>
										</button>
									);
								}}
							</For>
						</div>
					</section>

					{/* Launch bar: side + time control + PELEAR */}
					<section
						aria-label="Configuración de partida"
						class="flex flex-wrap items-center gap-4 border border-border bg-card px-5 py-4 lg:gap-6"
					>
						<div class="flex flex-wrap items-center gap-2">
							<span class="font-mono text-[10.5px] tracking-[0.2em] text-muted-foreground uppercase">
								Jugás con
							</span>
							<For
								each={[
									{ id: 'w' as SideChoice, label: 'Blancas' },
									{ id: 'b' as SideChoice, label: 'Negras' },
									{ id: 'random' as SideChoice, label: 'Al azar' },
								]}
							>
								{(opt) => (
									<button
										type="button"
										aria-pressed={sideChoice() === opt.id}
										onClick={() => setSideChoice(opt.id)}
										class={`rounded-[3px] border px-3 py-1.5 font-mono text-[11.5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aka ${
											sideChoice() === opt.id
												? 'border-foreground bg-foreground font-semibold text-background'
												: 'border-border bg-transparent text-muted-foreground hover:border-muted-foreground hover:text-foreground'
										}`}
									>
										{opt.label}
									</button>
								)}
							</For>
						</div>

						<span class="hidden h-7 w-px bg-border lg:block" aria-hidden="true" />

						<div class="flex flex-wrap items-center gap-2">
							<span class="font-mono text-[10.5px] tracking-[0.2em] text-muted-foreground uppercase">
								Ritmo
							</span>
							<For each={TIME_CONTROLS}>
								{(tc) => (
									<button
										type="button"
										aria-pressed={timeControlId() === tc.id}
										onClick={() => setTimeControlId(tc.id)}
										class={`rounded-[3px] border px-3 py-1.5 font-mono text-[11.5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aka ${
											timeControlId() === tc.id
												? 'border-foreground bg-foreground font-semibold text-background'
												: 'border-border bg-transparent text-muted-foreground hover:border-muted-foreground hover:text-foreground'
										}`}
									>
										{tc.label}
									</button>
								)}
							</For>
						</div>

						<div class="ml-auto flex items-center gap-3.5">
							<span class="hidden font-mono text-[10.5px] text-muted-foreground sm:inline">
								ENTER
							</span>
							<button
								type="button"
								onClick={() => launchMatch()}
								class="rounded-[3px] bg-aka px-7 py-3 font-mono text-[13px] font-bold tracking-[0.22em] text-[#fdfbf5] uppercase transition-colors hover:bg-aka-deep focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-foreground"
							>
								Pelear ▸
							</button>
						</div>
					</section>
				</div>
			}
		>
			{/* ============================================================
			   PHASE 2 — 3-COLUMN GAME TABLE WITH CLOCKS (07-tablero-juego.html)
			   ============================================================ */}
			<div class="space-y-7">
				{/* Top duel bar */}
				<header class="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
					<div class="flex flex-wrap items-center gap-3">
						<span class="rounded-[2px] border border-aka px-2.5 py-1 font-mono text-[11px] font-bold tracking-[0.2em] text-aka">
							VS
						</span>
						<p class="font-mono text-[11.5px] tracking-[0.06em] text-muted-foreground">
							<strong class="font-semibold text-foreground">{playerDisplayName()}</strong> contra{' '}
							<strong class="font-semibold text-foreground">{rival().shortName}</strong>
							{' · '}partida {Math.max(1, session().games)} de la sesión
							{' · '}ritmo {timeControl().shortLabel}
						</p>
					</div>

					<button
						type="button"
						onClick={() => setMuted((m) => !m)}
						aria-pressed={muted()}
						class="font-mono text-[11px] tracking-[0.08em] text-muted-foreground transition-colors hover:text-aka"
						title={muted() ? 'Activar sonido del tablero' : 'Silenciar tablero'}
					>
						{muted() ? 'sonido: off' : 'sonido: on'}
					</button>
				</header>

				{/* 3-column desk */}
				<div class="grid items-start gap-8 lg:grid-cols-[235px_minmax(0,580px)_minmax(0,1fr)]">
					{/* Left column: Rival portrait + live commentary */}
					<aside class="order-2 space-y-4 lg:order-1" aria-label="Ficha del rival">
						<div class="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.16em] text-muted-foreground uppercase">
							<span
								class={`size-[7px] rounded-full ${
									thinking()
										? 'animate-pulse bg-aka'
										: isFinished()
											? 'bg-muted-foreground/50'
											: 'bg-aka/60'
								}`}
								aria-hidden="true"
							/>
							<Show
								when={!isFinished()}
								fallback={<span>{gameResult()?.stamp.toLowerCase()}</span>}
							>
								<span>{thinking() ? 'pensando…' : 'tu turno'}</span>
							</Show>
						</div>

						<section class="border border-border bg-card p-6 text-center">
							<ChessSilhouette
								type={rival().piece}
								class={`mx-auto h-20 w-auto transition-colors ${
									thinking() ? 'text-aka' : 'text-muted-foreground'
								}`}
							/>
							<h2 class="mt-3.5 font-mincho text-2xl font-semibold text-foreground">
								{rival().shortName}
							</h2>
							<p class="mt-0.5 font-mono text-[10.5px] tracking-[0.1em] text-muted-foreground uppercase">
								{rival().elo} ELO · NIVEL {rival().level} · {rival().tierLabel}
							</p>
							<div
								class="mt-3 flex justify-center gap-1"
								role="img"
								aria-label={`Dificultad ${rival().difficultyPips} de 5`}
							>
								<For each={[1, 2, 3, 4, 5]}>
									{(pip) => (
										<i
											class={`block h-1 w-5 ${
												pip <= rival().difficultyPips
													? 'bg-aka'
													: 'bg-muted-foreground/25'
											}`}
										/>
									)}
								</For>
							</div>
						</section>

						<section class="space-y-2.5 border border-border bg-card/80 p-4">
							<p class="flex justify-between font-mono text-[11px] text-muted-foreground">
								<span>Juega con</span>
								<strong class="font-semibold text-foreground">
									{botColor() === 'w' ? 'blancas' : 'negras'}
								</strong>
							</p>
							<p class="flex justify-between font-mono text-[11px] text-muted-foreground">
								<span>Tempo</span>
								<strong class="font-semibold text-foreground">{rival().responseTempo}</strong>
							</p>
							<p class="flex justify-between gap-2 font-mono text-[11px] text-muted-foreground">
								<span>Estilo</span>
								<strong class="truncate font-semibold text-foreground">{rival().epithet}</strong>
							</p>
							<p
								class="border-t border-border pt-2.5 font-mincho text-[13.5px] leading-relaxed text-foreground/90"
								aria-live="polite"
							>
								“{commentary()}”
							</p>
						</section>
					</aside>

					{/* Center column: Top clock + Evalbar + Board + Bottom clock */}
					<section class="order-1 flex flex-col items-center lg:order-2" aria-label="Partida en curso">
						{/* Top clock bar */}
						<div class="mb-3 flex w-full items-center justify-between gap-3">
							<div class="flex items-center gap-2.5">
								<span class="inline-flex size-7 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
									<ChessSilhouette type={topSide().piece} class="h-4 w-auto" />
								</span>
								<div>
									<p class="text-[13px] leading-tight font-semibold text-foreground">
										{topSide().name}
									</p>
									<p class="font-mono text-[9.5px] text-muted-foreground">
										{topSide().sub}
									</p>
								</div>
							</div>

							<div
								role="timer"
								aria-label={`Reloj de ${topSide().name}: ${formatClockMs(topSide().ms)}`}
								class={`rounded-[4px] border bg-card px-3.5 py-1.5 text-right font-mono text-xl leading-none tracking-wider transition-colors sm:text-2xl ${
									topSide().isLow && topSide().isActive
										? 'animate-pulse border-aka text-aka'
										: topSide().isActive
											? 'border-aka text-foreground'
											: 'border-border text-muted-foreground'
								}`}
							>
								<span
									class={`mb-1 block text-[8.5px] tracking-[0.18em] uppercase ${
										topSide().isActive ? 'text-aka' : 'text-muted-foreground/80'
									}`}
								>
									{topSide().ms === null
										? 'sin reloj'
										: topSide().isActive
											? topSide().isPlayer ? 'tu turno' : 'pensando'
											: 'esperando'}
								</span>
								{formatClockMs(topSide().ms)}
							</div>
						</div>

						{/* Evalbar + 8x8 Board */}
						<div class="relative flex w-full items-stretch gap-2.5">
							{/* Vertical eval bar */}
							<div
								class="relative hidden w-2.5 shrink-0 overflow-hidden border border-border bg-[#1c1812] sm:block"
								role="img"
								aria-label={`Evaluación de la posición: ${evalWhitePercent()}% blancas`}
							>
								<div
									class={`absolute right-0 left-0 bg-[#e9dcc0] transition-all duration-500 ${
										flipped() ? 'top-0' : 'bottom-0'
									}`}
									style={{ height: `${evalWhitePercent()}%` }}
								/>
							</div>

							{/* Board */}
							<div
								class="relative flex-1"
								onContextMenu={(e) => e.preventDefault()}
							>
								<div
									role="grid"
									aria-label="Tablero de ajedrez"
									class="grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden border border-border shadow-[0_24px_56px_-28px_rgba(0,0,0,0.65)]"
								>
									<For each={displayRanks()}>
										{(rank, rankIdx) => (
											<For each={displayFiles()}>
												{(file, fileIdx) => {
													const square = `${file}${rank}` as Square;
													const boardRankIdx = RANKS.indexOf(rank);
													const boardFileIdx = FILES.indexOf(file);
													const isDark = (boardRankIdx + boardFileIdx) % 2 === 1;

													const piece = () => boardState().board[boardRankIdx][boardFileIdx];
													const isSelected = () => selectedSquare() === square;
													const isLegal = () => legalTargets().has(square);
													const isLastFrom = () => lastMove()?.from === square;
													const isLastTo = () => lastMove()?.to === square;
													const isCheckedKing = () => checkedKingSquare() === square;
													const markForSquare = () =>
														markedSquares().find((m) => m.square === square) ?? null;
													const glideForSquare = () => {
														const g = glide();
														return g && g.to === square ? g : null;
													};

													return (
														<button
															type="button"
															role="gridcell"
															aria-label={`Casilla ${square}${piece() ? `, pieza ${piece()!.color === 'w' ? 'blanca' : 'negra'} ${piece()!.type}` : ''}`}
															onClick={() => handleSquareClick(square)}
															onContextMenu={(e) => e.preventDefault()}
															onMouseDown={(e) => handleRightMouseDown(square, e)}
															onMouseEnter={() => {
																if (rightDragStart()) setRightDragHover(square);
															}}
															onMouseUp={(e) => handleRightMouseUp(square, e)}
															draggable={Boolean(
																piece() &&
																piece()!.color === playerColor() &&
																!thinking() &&
																!isFinished(),
															)}
															onDragStart={(e) => {
																if (!piece() || piece()!.color !== playerColor() || thinking() || isFinished()) {
																	e.preventDefault();
																	return;
																}
																clearAnnotations();
																setSelectedSquare(square);
																e.dataTransfer?.setData('text/plain', square);
															}}
															onDragOver={(e) => {
																if (legalTargets().has(square)) {
																	e.preventDefault();
																}
															}}
															onDrop={(e) => {
																e.preventDefault();
																const from = e.dataTransfer?.getData('text/plain') as Square | undefined;
																if (from && from !== square) {
																	tryMove(from, square);
																}
															}}
															class={`relative flex items-center justify-center transition-colors focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring ${
																glideForSquare() ? 'z-20' : ''
															} ${
																isDark ? 'bg-[#a07c4e]' : 'bg-[#e9dcc0]'
															} ${
																isLastFrom()
																	? 'after:pointer-events-none after:absolute after:inset-0 after:bg-[#f2c94c]/30'
																	: ''
															} ${
																isLastTo()
																	? 'after:pointer-events-none after:absolute after:inset-0 after:bg-[#f2c94c]/42 shadow-[inset_0_0_0_2px_rgba(217,84,72,0.55)]'
																	: ''
															} ${
																isSelected()
																	? 'after:pointer-events-none after:absolute after:inset-0 after:bg-[#f2c94c]/50 shadow-[inset_0_0_0_2.5px_var(--aka)]'
																	: ''
															} ${
																isCheckedKing()
																	? 'after:pointer-events-none after:absolute after:inset-0 after:bg-aka/40 shadow-[inset_0_0_0_3px_var(--aka)]'
																	: ''
															}`}
														>
															{/* Right-click square highlight */}
															<Show when={markForSquare()}>
																{(m) => (
																	<span
																		aria-hidden="true"
																		class="pointer-events-none absolute inset-0 z-[5]"
																		style={{ background: ANNOTATION_FILLS[m().color].square }}
																	/>
																)}
															</Show>
															<Show when={fileIdx() === 0}>
																<span
																	aria-hidden="true"
																	class={`pointer-events-none absolute top-0.5 left-1 z-10 font-mono text-[9px] leading-none sm:text-[10px] ${
																		isDark ? 'text-[#e9dcc0]/80' : 'text-[#6e5425]'
																	}`}
																>
																	{rank}
																</span>
															</Show>

															<Show when={rankIdx() === 7}>
																<span
																	aria-hidden="true"
																	class={`pointer-events-none absolute right-1 bottom-0.5 z-10 font-mono text-[9px] leading-none sm:text-[10px] ${
																		isDark ? 'text-[#e9dcc0]/80' : 'text-[#6e5425]'
																	}`}
																>
																	{file}
																</span>
															</Show>

															<Show when={piece()}>
																{(p) => (
																	<span
																		class={`relative z-10 flex size-full items-center justify-center ${
																			glideForSquare()
																				? glideForSquare()!.settled
																					? 'transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
																					: ''
																				: isSelected()
																					? 'scale-105 transition-transform duration-150'
																					: 'transition-transform duration-150 hover:scale-[1.03]'
																		}`}
																		style={
																			glideForSquare() && !glideForSquare()!.settled
																				? {
																						transform: `translate(${glideForSquare()!.dx * 100}%, ${glideForSquare()!.dy * 100}%)`,
																					}
																				: undefined
																		}
																	>
																		<ChessPiece type={p().type} color={p().color} />
																	</span>
																)}
															</Show>

															<Show when={isLegal()}>
																<span
																	aria-hidden="true"
																	class={
																		piece()
																			? 'pointer-events-none absolute inset-[5%] z-20 rounded-full border-[4px] border-[#14110d]/28'
																			: 'pointer-events-none z-20 size-[30%] rounded-full bg-[#14110d]/24'
																	}
																/>
															</Show>
														</button>
													);
												}}
											</For>
										)}
									</For>
								</div>

								{/* Reference arrows SVG overlay (right-click drag) */}
								<Show when={arrows().length > 0 || previewArrow()}>
									<svg
										viewBox="0 0 800 800"
										aria-hidden="true"
										class="pointer-events-none absolute inset-0 z-30 size-full"
									>
										<For each={arrows()}>
											{(arrow) => {
												const geom = () => computeArrowGeometry(arrow.from, arrow.to, flipped());
												return (
													<Show when={geom()}>
														{(g) => (
															<g>
																<line
																	x1={g().x1}
																	y1={g().y1}
																	x2={g().x2}
																	y2={g().y2}
																	stroke={ANNOTATION_FILLS[arrow.color].arrow}
																	stroke-width="18"
																	stroke-linecap="round"
																/>
																<polygon
																	points={g().headPoints}
																	fill={ANNOTATION_FILLS[arrow.color].arrow}
																/>
															</g>
														)}
													</Show>
												);
											}}
										</For>
										<Show when={previewArrow()}>
											{(draft) => {
												const geom = () => computeArrowGeometry(draft().from, draft().to, flipped());
												return (
													<Show when={geom()}>
														{(g) => (
															<g opacity="0.65">
																<line
																	x1={g().x1}
																	y1={g().y1}
																	x2={g().x2}
																	y2={g().y2}
																	stroke={ANNOTATION_FILLS[draft().color].arrow}
																	stroke-width="18"
																	stroke-linecap="round"
																/>
																<polygon
																	points={g().headPoints}
																	fill={ANNOTATION_FILLS[draft().color].arrow}
																/>
															</g>
														)}
													</Show>
												);
											}}
										</Show>
									</svg>
								</Show>

								{/* Promotion modal */}
								<Show when={pendingPromotion()}>
									{(promo) => (
										<div class="absolute inset-0 z-20 flex items-center justify-center bg-background/85 p-4 backdrop-blur-[2px]">
											<div class="w-full max-w-xs border border-border bg-card p-5 text-center shadow-lg">
												<p class="font-mono text-[11px] tracking-[0.2em] text-aka uppercase">
													Coronación
												</p>
												<p class="mt-1 font-mincho text-base font-semibold">
													Elegí la pieza
												</p>
												<div class="mt-4 grid grid-cols-4 gap-2">
													<For each={['q', 'r', 'b', 'n'] as PieceType[]}>
														{(pt) => (
															<button
																type="button"
																onClick={() => executePlayerMove(promo().from, promo().to, pt)}
																class="flex aspect-square items-center justify-center rounded-sm border border-border bg-secondary transition-colors hover:border-aka hover:bg-card"
																aria-label={`Coronar a ${pt}`}
															>
																<ChessPiece type={pt} color={promo().color} class="size-9" />
															</button>
														)}
													</For>
												</div>
												<button
													type="button"
													onClick={() => setPendingPromotion(null)}
													class="mt-3 text-[12px] text-muted-foreground underline underline-offset-4 hover:text-foreground"
												>
													Cancelar
												</button>
											</div>
										</div>
									)}
								</Show>
							</div>
						</div>

						{/* Bottom clock bar */}
						<div class="mt-3 flex w-full items-center justify-between gap-3">
							<div
								role="timer"
								aria-label={`Reloj de ${bottomSide().name}: ${formatClockMs(bottomSide().ms)}`}
								class={`rounded-[4px] border bg-card px-3.5 py-1.5 font-mono text-xl leading-none tracking-wider transition-colors sm:text-2xl ${
									bottomSide().isLow && bottomSide().isActive
										? 'animate-pulse border-aka text-aka'
										: bottomSide().isActive
											? 'border-aka text-foreground'
											: 'border-border text-muted-foreground'
								}`}
							>
								<span
									class={`mb-1 block text-[8.5px] tracking-[0.18em] uppercase ${
										bottomSide().isActive ? 'text-aka' : 'text-muted-foreground/80'
									}`}
								>
									{bottomSide().ms === null
										? 'sin reloj'
										: bottomSide().isActive
											? bottomSide().isPlayer ? 'tu turno' : 'pensando'
											: 'esperando'}
								</span>
								{formatClockMs(bottomSide().ms)}
							</div>

							<div class="flex items-center gap-2.5 text-right">
								<div>
									<p class="text-[13px] leading-tight font-semibold text-foreground">
										{bottomSide().name}
									</p>
									<p class="font-mono text-[9.5px] text-muted-foreground">
										{bottomSide().sub}
									</p>
								</div>
								<span class="inline-flex size-7 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
									<ChessSilhouette type={bottomSide().piece} class="h-4 w-auto" />
								</span>
							</div>
						</div>

						{/* End-of-game banner */}
						<Show when={gameResult()}>
							{(res) => (
								<div class="mt-4 flex w-full flex-wrap items-center justify-between gap-3 border border-aka/50 bg-card px-4 py-3">
									<div class="flex items-center gap-3">
										<span class="hanko px-2 py-1 font-mono text-[10px] font-semibold">
											{res().stamp}
										</span>
										<p class="font-mincho text-sm font-semibold text-foreground">
											{res().title}
										</p>
									</div>
									<div class="flex flex-wrap items-center gap-2">
										<button
											type="button"
											onClick={() => launchMatch()}
											class="rounded-[3px] border border-border bg-secondary px-3 py-1.5 font-mono text-[11px] font-medium text-foreground transition-colors hover:border-aka hover:text-aka"
										>
											Revancha
										</button>
										<Show when={res().playerWon && nextRival()}>
											{(next) => (
												<button
													type="button"
													onClick={() => launchMatch(next().id)}
													class="rounded-[3px] bg-aka px-3 py-1.5 font-mono text-[11px] font-semibold text-[#fdfbf5] transition-colors hover:bg-aka-deep"
												>
													Enfrentar a {next().shortName} ({next().elo})
												</button>
											)}
										</Show>
										<button
											type="button"
											onClick={returnToSelect}
											class="rounded-[3px] border border-border px-3 py-1.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-aka hover:text-aka"
										>
											Parrilla
										</button>
									</div>
								</div>
							)}
						</Show>
					</section>

					{/* Right column: Partida actions + Libreta (moves + opening + captured + shortcuts) */}
					<aside class="order-3 space-y-5" aria-label="Detalles de la partida">
						<section class="border border-border bg-card p-3.5" aria-label="Acciones de la partida">
							<p class="font-mono text-[10px] tracking-[0.22em] text-muted-foreground uppercase">
								Partida
							</p>
							<div class="mt-2.5 flex flex-col gap-2">
								<button
									type="button"
									onClick={returnToSelect}
									class="flex w-full items-center justify-between gap-2 rounded-[3px] bg-foreground px-3 py-2.5 font-mono text-[11.5px] font-semibold text-background transition-colors hover:bg-aka hover:text-[#fdfbf5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aka"
								>
									<span aria-hidden="true" class="text-xs">⇄</span>
									<span class="flex-1 text-center">Cambiar rival</span>
									<span class="w-4" aria-hidden="true" />
								</button>

								<button
									type="button"
									onClick={handleUndoKintsugi}
									disabled={!canMend()}
									title="Deshace tu última jugada dejando la cicatriz anotada"
									class="flex w-full items-center justify-between gap-2 rounded-[3px] border border-border bg-background/40 px-3 py-2 font-mono text-[11.5px] text-muted-foreground transition-colors hover:border-aka hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aka"
								>
									<span aria-hidden="true" class="text-xs">↺</span>
									<span class="flex-1 text-center">Deshacer jugada</span>
									<kbd class="font-mono text-[10px] text-muted-foreground/75">D</kbd>
								</button>

								<button
									type="button"
									onClick={handleOfferDraw}
									disabled={isFinished()}
									class="flex w-full items-center justify-between gap-2 rounded-[3px] border border-border bg-background/40 px-3 py-2 font-mono text-[11.5px] text-muted-foreground transition-colors hover:border-aka hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aka"
								>
									<span aria-hidden="true" class="text-xs">½</span>
									<span class="flex-1 text-center">Ofrecer tablas</span>
									<span class="w-4" aria-hidden="true" />
								</button>

								<button
									type="button"
									onClick={handleResign}
									disabled={isFinished()}
									class="flex w-full items-center justify-between gap-2 rounded-[3px] border border-border bg-background/40 px-3 py-2 font-mono text-[11.5px] text-muted-foreground/80 transition-colors hover:border-aka hover:text-aka disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aka"
								>
									<span aria-hidden="true" class="text-xs">⚑</span>
									<span class="flex-1 text-center">Abandonar</span>
									<kbd class="font-mono text-[10px] text-muted-foreground/75">Esc</kbd>
								</button>
							</div>
						</section>

						<section>
							<p class="flex items-baseline justify-between gap-2 font-mono text-[10.5px] tracking-[0.22em] text-muted-foreground uppercase">
								<span>Jugadas</span>
								<span class="truncate text-[10px] tracking-[0.08em] normal-case text-muted-foreground/85">
									apertura: {openingName()}
								</span>
							</p>

							<Show when={mendCount() > 0}>
								<p class="mt-2 border border-aka/35 bg-aka/10 px-2.5 py-1 font-mono text-[10.5px] text-foreground">
									<span class="font-semibold text-aka">KINTSUGI ·</span> {mendCount()}{' '}
									{mendCount() === 1 ? 'remiendo' : 'remiendos'}
								</p>
							</Show>

							<div class="mt-2.5 max-h-[262px] overflow-y-auto border border-border bg-card p-1 font-mono text-[12px]">
								<Show
									when={movePairs().length > 0}
									fallback={
										<p class="px-3 py-8 text-center text-[12px] text-muted-foreground">
											Mové una pieza para empezar la libreta.
										</p>
									}
								>
									<For each={movePairs()}>
										{(pair) => (
											<div class="grid grid-cols-[28px_1fr_1fr_auto] items-center gap-1.5 px-2 py-1 odd:bg-secondary/45">
												<span class="text-muted-foreground">{pair.number}.</span>
												<span class="flex items-center gap-1 text-foreground">
													{pair.white?.spanishSan ?? ''}
													<Show when={pair.white?.mended}>
														<span class="rounded-[2px] bg-aka/15 px-1 text-[8.5px] text-aka">
															remiendo
														</span>
													</Show>
												</span>
												<span class="flex items-center gap-1 text-foreground">
													{pair.black?.spanishSan ?? ''}
													<Show when={pair.black?.mended}>
														<span class="rounded-[2px] bg-aka/15 px-1 text-[8.5px] text-aka">
															remiendo
														</span>
													</Show>
												</span>
												<span class="text-right text-[10px] text-muted-foreground/80">
													{pair.white ? formatMoveDurationMs(pair.white.durationMs) : ''}
													{pair.black ? ` · ${formatMoveDurationMs(pair.black.durationMs)}` : ''}
												</span>
											</div>
										)}
									</For>
								</Show>
							</div>

							<p class="mt-2 flex justify-between border-t border-dashed border-border pt-2 font-mono text-[11px] text-muted-foreground">
								<span>
									{isFinished()
										? 'Partida finalizada'
										: boardState().turn === 'w'
											? 'Blancas por mover'
											: 'Negras por mover'}
								</span>
								<strong class="font-semibold text-foreground">
									{movePairs().length + (boardState().turn === 'w' ? 1 : 0)}. …?
								</strong>
							</p>
						</section>

						{/* Captured pieces */}
						<section>
							<p class="flex items-baseline justify-between font-mono text-[10.5px] tracking-[0.22em] text-muted-foreground uppercase">
								<span>Piezas capturadas</span>
								<Show when={capturedSummary().diff !== 0}>
									<span class="text-[10px] tracking-[0.06em] normal-case">
										{capturedSummary().diff > 0
											? `Blancas +${capturedSummary().diff}`
											: `Negras +${Math.abs(capturedSummary().diff)}`}
									</span>
								</Show>
							</p>
							<div class="mt-2.5 space-y-2">
								<div class="flex min-h-6 items-center gap-2.5">
									<span class="w-16 shrink-0 truncate font-mono text-[9.5px] tracking-[0.14em] text-muted-foreground uppercase">
										{playerDisplayName()}
									</span>
									<div class="flex flex-wrap items-center gap-0.5">
										<Show
											when={playerCapturedPieces().length > 0}
											fallback={
												<span class="font-mono text-[10.5px] text-muted-foreground/75">
													aún nada
												</span>
											}
										>
											<For each={playerCapturedPieces()}>
												{(pt) => <ChessPiece type={pt} color={botColor()} class="size-5" />}
											</For>
										</Show>
									</div>
								</div>
								<div class="flex min-h-6 items-center gap-2.5">
									<span class="w-16 shrink-0 truncate font-mono text-[9.5px] tracking-[0.14em] text-muted-foreground uppercase">
										{rival().shortName}
									</span>
									<div class="flex flex-wrap items-center gap-0.5">
										<Show
											when={rivalCapturedPieces().length > 0}
											fallback={
												<span class="font-mono text-[10.5px] text-muted-foreground/75">
													aún nada
												</span>
											}
										>
											<For each={rivalCapturedPieces()}>
												{(pt) => <ChessPiece type={pt} color={playerColor()} class="size-5" />}
											</For>
										</Show>
									</div>
								</div>
							</div>
						</section>

						{/* Keyboard shortcuts */}
						<section>
							<p class="font-mono text-[10.5px] tracking-[0.22em] text-muted-foreground uppercase">
								Atajos
							</p>
							<div class="mt-2.5 space-y-1.5 font-mono text-[11px] text-muted-foreground">
								<p>
									<kbd class="mr-2 rounded-[3px] border border-b-2 border-border bg-card px-1.5 py-0.5 text-foreground">
										D
									</kbd>
									deshacer jugada
								</p>
								<p>
									<kbd class="mr-2 rounded-[3px] border border-b-2 border-border bg-card px-1.5 py-0.5 text-foreground">
										F
									</kbd>
									voltear tablero
								</p>
								<p>
									<kbd class="mr-2 rounded-[3px] border border-b-2 border-border bg-card px-1.5 py-0.5 text-foreground">
										Esc
									</kbd>
									abandonar / volver
								</p>
								<p>
									<kbd class="mr-2 rounded-[3px] border border-b-2 border-border bg-card px-1.5 py-0.5 text-foreground">
										Click der.
									</kbd>
									flechas y marcas
								</p>
							</div>
						</section>

						<p class="border-t border-border pt-3 font-mono text-[10px] text-muted-foreground/80">
							{engineMode() === 'fallback'
								? 'Motor local de respaldo activo (sin WASM).'
								: 'Stockfish 19 WASM · corre 100% en tu navegador.'}
						</p>
					</aside>
				</div>
			</div>
		</Show>
	);
};
