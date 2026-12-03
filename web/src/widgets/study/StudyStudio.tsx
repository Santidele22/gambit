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
import { detectOpeningName } from '../../features/chess/openings';
import {
	DEFAULT_RIVAL_ID,
	RIVALS,
	RIVAL_CATEGORIES,
	getRivalById,
	type RivalId,
} from '../../features/chess/rivals';
import { playChessSound } from '../../features/chess/sound';
import { StockfishWorkerEngine, type CandidateMove } from '../../features/chess/uci';
import {
	QUALITY_META,
	buildBotCoachNote,
	classifyMoveQuality,
	computeAccuracyPct,
	computeEvalDropCp,
	formatPvSan,
	normalizeScoreFromWhite,
	uciToSan,
	type BotCoachNote,
	type GameReviewSummary,
	type MoveQuality,
	type PlyReview,
} from '../../features/study/analysis';
import {
	DRILL_LEVELS,
	ENDGAME_DRILLS,
	OPENING_DRILLS,
	STRATEGY_DRILLS,
	TACTIC_DRILLS,
	type DrillLevel,
	type EndgameDrill,
	type OpeningDrill,
	type StrategyDrill,
	type TacticDrill,
} from '../../features/study/catalog';
import {
	mapChessComGames,
	mapChessComProfile,
	mapChessComStats,
	type ChessComGame,
	type ChessComProfile,
	type ChessComStats,
	type RawChessComGame,
	type RawChessComProfileResponse,
	type RawChessComStatsResponse,
} from '../../features/study/chessCom';
import {
	parsePgnMetadata,
	parsePgnWithClocks,
	reviewLocalScar,
	type LocalScar,
	type ParsedPly,
	type PgnMetadata,
} from '../../features/study/pgnClock';
import { ChessPiece } from '../chess/ChessPieces';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;
const SCARS_KEY = 'gambit_scars_v1';
const CHESSCOM_USER_KEY = 'gambit_chesscom_user_v1';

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

type StudyTab = 'analisis' | 'chesscom' | 'repaso' | 'finales' | 'tactica' | 'planes';

interface EvalSummary {
	scoreText: string;
	whitePct: number;
	bestMove: string;
}

function formatEvalFromWhite(scoreCp: number | null, mateIn: number | null, turn: 'w' | 'b'): { scoreText: string; whitePct: number } {
	const sign = turn === 'w' ? 1 : -1;
	if (mateIn !== null) {
		const m = mateIn * sign;
		return {
			scoreText: m > 0 ? `+M${Math.abs(m)}` : `-M${Math.abs(m)}`,
			whitePct: m > 0 ? 95 : 5,
		};
	}
	const cp = (scoreCp ?? 0) * sign;
	const pawns = cp / 100;
	const scoreText = `${pawns >= 0 ? '+' : ''}${pawns.toFixed(2)}`;
	const clamped = Math.max(-600, Math.min(600, cp));
	const whitePct = Math.round(50 + (clamped / 600) * 45);
	return { scoreText, whitePct };
}

function randomSquare(): Square {
	const f = FILES[Math.floor(Math.random() * 8)];
	const r = RANKS[Math.floor(Math.random() * 8)];
	return `${f}${r}` as Square;
}

export const StudyStudio: Component = () => {
	const chess = new Chess();
	let engine: StockfishWorkerEngine | null = null;

	const [tab, setTab] = createSignal<StudyTab>('analisis');
	const [posVersion, setPosVersion] = createSignal(0);
	const [flipped, setFlipped] = createSignal(false);
	const [selectedSq, setSelectedSq] = createSignal<Square | null>(null);
	const [hintArrow, setHintArrow] = createSignal<BoardArrow | null>(null);
	const [hintBusy, setHintBusy] = createSignal(false);
	const [statusMsg, setStatusMsg] = createSignal<string>('Cargá un FEN/PGN o elegí un módulo para empezar.');

	// Análisis / Repaso state
	const [pgnInput, setPgnInput] = createSignal('');
	const [fenInput, setFenInput] = createSignal('');
	const [plies, setPlies] = createSignal<ParsedPly[]>([]);
	const [pgnMeta, setPgnMeta] = createSignal<PgnMetadata | null>(null);
	const [plyIndex, setPlyIndex] = createSignal(-1);
	const [evalInfo, setEvalInfo] = createSignal<EvalSummary | null>(null);
	const [selectedRivalId, setSelectedRivalId] = createSignal<RivalId>(DEFAULT_RIVAL_ID);
	const [liveAnalysis, setLiveAnalysis] = createSignal(true);
	const [liveBusy, setLiveBusy] = createSignal(false);
	const [liveRawLines, setLiveRawLines] = createSignal<CandidateMove[]>([]);
	const [gameReview, setGameReview] = createSignal<GameReviewSummary | null>(null);
	const [reviewBusy, setReviewBusy] = createSignal(false);
	const [reviewProgress, setReviewProgress] = createSignal<{ done: number; total: number }>({
		done: 0,
		total: 0,
	});
	const [sparringActive, setSparringActive] = createSignal(false);
	const [sparringColor, setSparringColor] = createSignal<'w' | 'b'>('w');
	const [sparringBusy, setSparringBusy] = createSignal(false);
	const [sparringMoves, setSparringMoves] = createSignal<string[]>([]);
	let reviewAbort = false;
	let liveTimer: number | null = null;
	let liveSeq = 0;

	const selectedRival = createMemo(() => getRivalById(selectedRivalId()));

	const liveLinesView = createMemo(() => {
		const fen = boardState().fen;
		const turn = boardState().turn;
		return liveRawLines().map((line) => {
			const formatted = formatEvalFromWhite(line.scoreCp, line.mateIn, turn);
			const pvSan = formatPvSan(fen, line.pvMoves ?? [line.move], 5);
			return {
				multipv: line.multipv,
				scoreText: formatted.scoreText,
				whitePct: formatted.whitePct,
				pvSan,
				firstMoveUci: line.move,
			};
		});
	});

	const currentReviewedPly = createMemo<PlyReview | null>(() => {
		const rev = gameReview();
		const idx = plyIndex();
		if (!rev || idx < 0) return null;
		return rev.plies[idx] ?? null;
	});

	const coachNote = createMemo<BotCoachNote | null>(() => {
		if (tab() !== 'analisis') return null;
		const rival = selectedRival();
		const reviewed = currentReviewedPly();
		const list = plies();
		if (reviewed && !sparringActive() && list[reviewed.plyIndex]) {
			const ply = list[reviewed.plyIndex];
			return buildBotCoachNote({
				rival,
				fenBefore: ply.fenBefore,
				fenAfter: ply.fenAfter,
				playedSan: ply.san,
				bestMoveUci: reviewed.bestMoveUci,
				lines: reviewed.lines,
				quality: reviewed.quality,
				evalDropCp: reviewed.evalDropCp,
			});
		}
		const lines = liveRawLines();
		if (lines.length === 0) return null;
		const fen = boardState().fen;
		return buildBotCoachNote({
			rival,
			fenBefore: fen,
			fenAfter: fen,
			bestMoveUci: lines[0].move,
			lines,
		});
	});
	const [scars, setScars] = createSignal<LocalScar[]>([]);
	const [scarNote, setScarNote] = createSignal('');
	const [chessComUser, setChessComUser] = createSignal('');
	const [syncStatus, setSyncStatus] = createSignal('');
	const [chessComProfile, setChessComProfile] = createSignal<ChessComProfile | null>(null);
	const [chessComStats, setChessComStats] = createSignal<ChessComStats | null>(null);
	const [chessComGames, setChessComGames] = createSignal<ChessComGame[]>([]);
	const [chessComLoading, setChessComLoading] = createSignal(false);

	// Drills state
	const [drillLevel, setDrillLevel] = createSignal<DrillLevel>('principiante');
	const [activeEndgame, setActiveEndgame] = createSignal<EndgameDrill | null>(null);
	const [activeTactic, setActiveTactic] = createSignal<TacticDrill | null>(null);
	const [activeOpening, setActiveOpening] = createSignal<OpeningDrill | null>(null);
	const [activeStrategy, setActiveStrategy] = createSignal<StrategyDrill>(STRATEGY_DRILLS[0]);
	const [strategyChoice, setStrategyChoice] = createSignal<number | null>(null);

	const filteredOpenings = createMemo(() =>
		OPENING_DRILLS.filter((op) => op.level === drillLevel()),
	);
	const filteredStrategies = createMemo(() =>
		STRATEGY_DRILLS.filter((st) => st.level === drillLevel()),
	);
	const plyPairs = createMemo(() => {
		const list = plies();
		const pairs: Array<{ number: number; white?: ParsedPly; whiteIdx: number; black?: ParsedPly; blackIdx: number }> = [];
		for (let i = 0; i < list.length; i += 2) {
			pairs.push({
				number: Math.floor(i / 2) + 1,
				white: list[i],
				whiteIdx: i,
				black: list[i + 1],
				blackIdx: i + 1,
			});
		}
		return pairs;
	});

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

	const saveChessComUsername = async (username: string) => {
		try {
			window.localStorage.setItem(CHESSCOM_USER_KEY, username);
		} catch {
			// Ignore storage errors.
		}
		if (authUser()) {
			await apiFetch('/study/progress/chesscom_profile', {
				method: 'PUT',
				body: JSON.stringify({
					completedCount: 1,
					attemptsCount: 1,
					dataJson: JSON.stringify({ username }),
				}),
			});
		}
	};

	const loadSavedChessComUsername = async () => {
		let saved = '';
		try {
			saved = window.localStorage.getItem(CHESSCOM_USER_KEY)?.trim() ?? '';
		} catch {
			saved = '';
		}

		if (authUser()) {
			const res = await apiFetch<Array<{ moduleId: string; dataJson?: string }>>('/study/progress');
			if (res.ok && Array.isArray(res.data)) {
				const row = res.data.find((r) => r.moduleId === 'chesscom_profile');
				if (row?.dataJson) {
					try {
						const parsed = JSON.parse(row.dataJson) as { username?: string };
						if (parsed.username) {
							saved = parsed.username.trim();
							window.localStorage.setItem(CHESSCOM_USER_KEY, saved);
						}
					} catch {
						// Ignore malformed JSON.
					}
				}
			}
		}

		if (saved && !chessComUser()) {
			setChessComUser(saved);
			void handleSyncChessCom(false);
		}
	};

	createEffect(() => {
		const user = authUser();
		void loadSavedChessComUsername();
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
				setStatusMsg('No se pudieron cargar tus posiciones guardadas.');
			}
		})();
	});

	onMount(() => {
		loadLocalScars();
		void loadSavedChessComUsername();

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
			if (liveTimer !== null) window.clearTimeout(liveTimer);
			reviewAbort = true;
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
			setEvalInfo(null);
			setGameReview(null);
			setSparringActive(false);
			setSparringMoves([]);
			setPosVersion((v) => v + 1);
			setStatusMsg(msg);
		} catch {
			setStatusMsg('FEN inválido. Revisá la cadena e intentá de nuevo.');
		}
	};

	const resetBoard = () => {
		chess.reset();
		setPlies([]);
		setPgnMeta(null);
		setPlyIndex(-1);
		setSelectedSq(null);
		setHintArrow(null);
		setEvalInfo(null);
		setGameReview(null);
		setLiveRawLines([]);
		setSparringActive(false);
		setSparringMoves([]);
		setPosVersion((v) => v + 1);
		setStatusMsg('Tablero reiniciado a la posición inicial.');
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
		setSparringActive(false);
		setSparringMoves([]);
		const rev = gameReview()?.plies[idx];
		if (rev) {
			const from = rev.bestMoveUci.slice(0, 2) as Square;
			const to = rev.bestMoveUci.slice(2, 4) as Square;
			setHintArrow(
				rev.quality === 'inaccuracy' || rev.quality === 'mistake' || rev.quality === 'blunder'
					? { from, to, color: 'green' }
					: null,
			);
			const formatted = formatEvalFromWhite(rev.evalAfterWhiteCp, rev.mateIn, 'w');
			setEvalInfo({
				scoreText: formatted.scoreText,
				whitePct: formatted.whitePct,
				bestMove: rev.bestMoveSan,
			});
		} else {
			setHintArrow(null);
			setEvalInfo(null);
		}
		setPosVersion((v) => v + 1);
	};

	const handleLoadPgn = () => {
		try {
			const parsed = parsePgnWithClocks(pgnInput());
			if (parsed.length === 0) {
				setStatusMsg('El PGN no contiene jugadas válidas.');
				return;
			}
			const meta = parsePgnMetadata(pgnInput());
			if (!meta.opening) {
				const detected = detectOpeningName(parsed.map((p) => p.san));
				if (detected && detected !== 'posición inicial') meta.opening = detected;
			}
			setPgnMeta(meta);
			setPlies(parsed);
			setGameReview(null);
			jumpToPly(parsed.length - 1);
			setStatusMsg(
				`PGN cargado (${parsed.length} medias jugadas). Podés analizar la partida o usar ← y →.`,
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
			const fen = chess.fen();
			const turn = chess.turn();
			const analysis = await sf.analyzePosition(fen, { multiPv: 3, depth: 12, movetimeMs: 320 });
			const top = analysis.lines[0];
			const bestUci = top?.move ?? analysis.bestMove;
			const from = bestUci.slice(0, 2) as Square;
			const to = bestUci.slice(2, 4) as Square;
			setHintArrow({ from, to, color: 'green' });
			setLiveRawLines(analysis.lines);
			const formatted = formatEvalFromWhite(top?.scoreCp ?? 0, top?.mateIn ?? null, turn);
			const bestSan = uciToSan(fen, bestUci);
			setEvalInfo({
				scoreText: formatted.scoreText,
				whitePct: formatted.whitePct,
				bestMove: bestSan,
			});
			setStatusMsg(`Stockfish (${formatted.scoreText}): mejor jugada ${bestSan}`);
		} catch {
			setStatusMsg('Stockfish no pudo calcular la evaluación en esta posición.');
		} finally {
			setHintBusy(false);
		}
	};

	// Live MultiPV analysis when stepping or playing in Análisis tab
	createEffect(() => {
		const isAnalisis = tab() === 'analisis';
		const enabled = liveAnalysis();
		const reviewing = reviewBusy();
		const sparring = sparringBusy();
		const state = boardState();

		if (!isAnalisis || !enabled || reviewing || sparring) {
			return;
		}
		if (state.isCheckmate || state.isDraw) {
			setLiveRawLines([]);
			return;
		}

		const seq = ++liveSeq;
		if (liveTimer !== null) window.clearTimeout(liveTimer);
		liveTimer = window.setTimeout(() => {
			setLiveBusy(true);
			void ensureEngine()
				.analyzePosition(state.fen, { multiPv: 3, depth: 11, movetimeMs: 260 })
				.then((analysis) => {
					if (seq !== liveSeq) return;
					setLiveRawLines(analysis.lines);
					const top = analysis.lines[0];
					if (top) {
						const formatted = formatEvalFromWhite(top.scoreCp, top.mateIn, state.turn);
						setEvalInfo({
							scoreText: formatted.scoreText,
							whitePct: formatted.whitePct,
							bestMove: uciToSan(state.fen, top.move),
						});
					}
				})
				.catch(() => {
					// Ignore superseded or transient worker errors.
				})
				.finally(() => {
					if (seq === liveSeq) setLiveBusy(false);
				});
		}, 180);
	});

	const runGameReview = async () => {
		const list = plies();
		if (list.length === 0 || reviewBusy()) return;
		reviewAbort = false;
		setReviewBusy(true);
		setReviewProgress({ done: 0, total: list.length });
		setStatusMsg(`Analizando partida (${list.length} medias jugadas) con Stockfish…`);

		try {
			const sf = ensureEngine();
			const startFen = list[0].fenBefore;
			let prevAnalysis = await sf.analyzePosition(startFen, { multiPv: 2, depth: 10, movetimeMs: 180 });
			let prevEvalWhite = normalizeScoreFromWhite(
				prevAnalysis.lines[0]?.scoreCp ?? 0,
				prevAnalysis.lines[0]?.mateIn ?? null,
				'w',
			);

			const reviewedPlies: PlyReview[] = [];
			const whiteLosses: number[] = [];
			const blackLosses: number[] = [];
			const emptyCounts = (): Record<MoveQuality, number> => ({
				best: 0,
				good: 0,
				inaccuracy: 0,
				mistake: 0,
				blunder: 0,
			});
			const counts = { w: emptyCounts(), b: emptyCounts() };

			for (let i = 0; i < list.length; i++) {
				if (reviewAbort) break;
				const ply = list[i];
				const afterTurn = ply.color === 'w' ? 'b' : 'w';
				const afterAnalysis = await sf.analyzePosition(ply.fenAfter, {
					multiPv: 2,
					depth: 10,
					movetimeMs: 180,
				});
				if (reviewAbort) break;

				const topAfter = afterAnalysis.lines[0];
				const evalAfterWhite = normalizeScoreFromWhite(
					topAfter?.scoreCp ?? 0,
					topAfter?.mateIn ?? null,
					afterTurn,
				);
				const bestBeforeUci = prevAnalysis.lines[0]?.move ?? prevAnalysis.bestMove;
				const quality = classifyMoveQuality(
					prevEvalWhite,
					evalAfterWhite,
					ply.color,
					ply.uci,
					bestBeforeUci,
				);
				const evalDropCp =
					ply.uci === bestBeforeUci
						? 0
						: computeEvalDropCp(prevEvalWhite, evalAfterWhite, ply.color);

				if (ply.color === 'w') whiteLosses.push(evalDropCp);
				else blackLosses.push(evalDropCp);
				counts[ply.color][quality] += 1;

				reviewedPlies.push({
					plyIndex: i,
					san: ply.san,
					uci: ply.uci,
					color: ply.color,
					evalAfterWhiteCp: evalAfterWhite,
					mateIn: topAfter?.mateIn ?? null,
					evalDropCp,
					bestMoveUci: bestBeforeUci,
					bestMoveSan: uciToSan(ply.fenBefore, bestBeforeUci),
					quality,
					lines: prevAnalysis.lines,
				});

				prevAnalysis = afterAnalysis;
				prevEvalWhite = evalAfterWhite;
				setReviewProgress({ done: i + 1, total: list.length });
			}

			if (!reviewAbort && reviewedPlies.length === list.length) {
				const summary: GameReviewSummary = {
					whiteAccuracy: computeAccuracyPct(whiteLosses),
					blackAccuracy: computeAccuracyPct(blackLosses),
					counts,
					plies: reviewedPlies,
				};
				setGameReview(summary);
				setStatusMsg(
					`Revisión completa · Blancas ${summary.whiteAccuracy}% · Negras ${summary.blackAccuracy}%`,
				);
				jumpToPly(plyIndex());
			} else {
				setStatusMsg('Revisión detenida.');
			}
		} catch {
			setStatusMsg('Error al analizar la partida con Stockfish.');
		} finally {
			setReviewBusy(false);
		}
	};

	const stopGameReview = () => {
		reviewAbort = true;
		engine?.stop();
	};

	const jumpToNextIssue = () => {
		const rev = gameReview();
		if (!rev) return;
		const isIssue = (q: MoveQuality) => q === 'inaccuracy' || q === 'mistake' || q === 'blunder';
		const current = plyIndex();
		const after = rev.plies.find((p) => p.plyIndex > current && isIssue(p.quality));
		const wrapped = after ?? rev.plies.find((p) => isIssue(p.quality));
		if (wrapped) {
			jumpToPly(wrapped.plyIndex);
			setStatusMsg(`${QUALITY_META[wrapped.quality].label}: ${wrapped.san} (mejor: ${wrapped.bestMoveSan})`);
		} else {
			setStatusMsg('¡No se detectaron imprecisiones ni errores en esta partida!');
		}
	};

	const triggerBotSparringMove = async () => {
		if (!sparringActive() || chess.isGameOver()) return;
		const rival = selectedRival();
		setSparringBusy(true);
		try {
			const reply = await ensureEngine().computeMove(chess.fen(), rival);
			if (!sparringActive()) return;
			const rf = reply.move.slice(0, 2) as Square;
			const rt = reply.move.slice(2, 4) as Square;
			const rp = reply.move.length === 5 ? reply.move[4] : undefined;
			const botMove = chess.move({ from: rf, to: rt, promotion: rp });
			if (botMove) {
				setSparringMoves((m) => [...m, botMove.san]);
				setPosVersion((v) => v + 1);
				playChessSound(botMove.captured ? 'capture' : 'move', false);
				if (chess.isCheckmate()) setStatusMsg(`¡Jaque mate de ${rival.shortName}!`);
				else if (chess.isDraw()) setStatusMsg('Tablas en la variante.');
				else setStatusMsg(`${rival.shortName} jugó ${botMove.san}. Tu turno.`);
			}
		} catch {
			setStatusMsg(`${rival.shortName} no pudo responder en esta posición.`);
		} finally {
			setSparringBusy(false);
		}
	};

	const startSparringHere = (color?: 'w' | 'b') => {
		const chosenColor = color ?? chess.turn();
		setSparringColor(chosenColor);
		setSparringMoves([]);
		setSparringActive(true);
		setHintArrow(null);
		const rival = selectedRival();
		setStatusMsg(`Sparring activo vs ${rival.shortName} (${rival.elo}). Jugás con ${chosenColor === 'w' ? 'Blancas' : 'Negras'}.`);
		if (chess.turn() !== chosenColor && !chess.isGameOver()) {
			void triggerBotSparringMove();
		}
	};

	const undoSparringMove = () => {
		if (!sparringActive() || sparringMoves().length === 0) return;
		chess.undo();
		if (chess.turn() !== sparringColor() && sparringMoves().length > 1) {
			chess.undo();
			setSparringMoves((m) => m.slice(0, -2));
		} else {
			setSparringMoves((m) => m.slice(0, -1));
		}
		setSelectedSq(null);
		setPosVersion((v) => v + 1);
	};

	const exitSparringToGame = () => {
		setSparringActive(false);
		setSparringMoves([]);
		if (plies().length > 0) {
			jumpToPly(plyIndex());
		}
		setStatusMsg('Volviste al análisis de la posición.');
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
				setStatusMsg('Posición guardada en tu cuenta.');
			} else {
				setStatusMsg('No se pudo guardar la posición en tu cuenta.');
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
		setStatusMsg('Posición guardada localmente (iniciá sesión para sincronizar).');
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

	const handleSyncChessCom = async (autoLoadLatest = true) => {
		const user = chessComUser().trim().toLowerCase();
		if (!user) return;
		setChessComLoading(true);
		setSyncStatus('Consultando datos y partidas en Chess.com…');
		try {
			const now = new Date();
			const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
			const [gamesRes, statsRes, profileRes] = await Promise.all([
				fetch(
					`https://api.chess.com/pub/player/${encodeURIComponent(user)}/games/${now.getUTCFullYear()}/${mm}`,
				),
				fetch(`https://api.chess.com/pub/player/${encodeURIComponent(user)}/stats`),
				fetch(`https://api.chess.com/pub/player/${encodeURIComponent(user)}`),
			]);
			if (!gamesRes.ok) throw new Error(`HTTP ${gamesRes.status}`);
			void saveChessComUsername(user);
			const gamesData = (await gamesRes.json()) as { games?: RawChessComGame[] };
			const mappedGames = mapChessComGames(gamesData.games ?? [], user);
			setChessComGames(mappedGames);

			if (statsRes.ok) {
				const statsData = (await statsRes.json()) as RawChessComStatsResponse;
				setChessComStats(mapChessComStats(statsData));
			} else {
				setChessComStats(null);
			}

			if (profileRes.ok) {
				const profileData = (await profileRes.json()) as RawChessComProfileResponse;
				setChessComProfile(mapChessComProfile(profileData));
			} else {
				setChessComProfile(null);
			}

			if (mappedGames.length === 0) {
				setSyncStatus('No se encontraron partidas con PGN este mes para ese usuario.');
				return;
			}
			setSyncStatus(`Se trajeron ${mappedGames.length} partidas de ${user} este mes.`);
			if (autoLoadLatest) {
				setPgnInput(mappedGames[0].pgn);
				setFlipped(mappedGames[0].playerColor === 'b');
				handleLoadPgn();
			}
		} catch {
			setSyncStatus('No se pudo conectar con Chess.com (revisá el usuario o pegá el PGN manualmente).');
		} finally {
			setChessComLoading(false);
		}
	};

	const analyzeChessComGame = (game: ChessComGame) => {
		setPgnInput(game.pgn);
		setFlipped(game.playerColor === 'b');
		handleLoadPgn();
		setTab('analisis');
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
		const from = drill.keyMoveUci.slice(0, 2) as Square;
		const to = drill.keyMoveUci.slice(2, 4) as Square;
		setHintArrow({ from, to, color: 'green' });
	};

	const executeKeyOpeningMove = (drill: OpeningDrill) => {
		loadFenPosition(drill.fen, `${drill.name}: ${drill.plan}`);
		const from = drill.keyMoveUci.slice(0, 2) as Square;
		const to = drill.keyMoveUci.slice(2, 4) as Square;
		try {
			const move = chess.move({ from, to, promotion: 'q' });
			setPosVersion((v) => v + 1);
			playChessSound(move.captured ? 'capture' : 'move', false);
			setHintArrow({ from, to, color: 'green' });
			setStatusMsg(`${drill.name} · Jugada clave: ${move.san}`);
		} catch {
			// Ignore if invalid.
		}
	};

	const changeDrillLevel = (level: DrillLevel) => {
		setDrillLevel(level);
		setStrategyChoice(null);
		const first = STRATEGY_DRILLS.find((st) => st.level === level);
		if (first) {
			setActiveStrategy(first);
			loadFenPosition(first.fen, `Estrategia (${level}): ${first.title}`);
		}
	};

	const selectStrategyOption = (idx: number) => {
		const st = activeStrategy();
		const opt = st.options[idx];
		if (!opt) return;
		setStrategyChoice(idx);
		setActiveOpening(null);
		setActiveEndgame(null);
		setActiveTactic(null);
		setFlipped(false);
		try {
			chess.load(st.fen);
			const from = opt.moveUci.slice(0, 2) as Square;
			const to = opt.moveUci.slice(2, 4) as Square;
			const promotion = opt.moveUci.length === 5 ? opt.moveUci[4] : undefined;
			const move = chess.move({ from, to, promotion });
			setSelectedSq(null);
			setHintArrow({
				from,
				to,
				color: idx === st.correctIndex ? 'green' : 'aka',
			});
			setEvalInfo(null);
			setPosVersion((v) => v + 1);
			playChessSound(move.captured ? 'capture' : 'move', false);
			setStatusMsg(
				idx === st.correctIndex
					? `¡Correcto! ${move.san} — ${st.title}`
					: `Jugaste ${move.san}. Revisá la explicación para ver el plan ideal.`,
			);
		} catch {
			setStatusMsg(st.explanation);
		}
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

				if (tab() === 'analisis' && sparringActive() && !chess.isGameOver()) {
					setSparringMoves((m) => [...m, move.san]);
					if (chess.isCheckmate()) {
						setStatusMsg('¡Jaque mate! Ganaste la variante.');
						return;
					}
					if (chess.isDraw()) {
						setStatusMsg('Tablas en la variante.');
						return;
					}
					if (chess.turn() !== sparringColor()) {
						void triggerBotSparringMove();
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
							{ id: 'analisis' as StudyTab, label: 'Análisis' },
							{ id: 'chesscom' as StudyTab, label: 'Chess.com' },
							{ id: 'repaso' as StudyTab, label: 'Errores y Repaso' },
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
					<Show when={tab() === 'analisis'}>
						<div class="space-y-4">
							<div class="flex flex-wrap items-center justify-between gap-2">
								<h2 class="font-mincho text-lg font-semibold">Análisis con Bot</h2>
								<div class="flex flex-wrap gap-1.5 font-mono text-[11px]">
									<button
										type="button"
										onClick={() => setLiveAnalysis((v) => !v)}
										class={`rounded-[3px] border px-2.5 py-1 ${
											liveAnalysis()
												? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400'
												: 'border-border text-muted-foreground hover:border-aka'
										}`}
										title="Evaluar automáticamente cada posición"
									>
										{liveAnalysis() ? (liveBusy() ? 'Vivo…' : 'Vivo ON') : 'Vivo OFF'}
									</button>
									<button
										type="button"
										onClick={() => void requestHint()}
										disabled={hintBusy()}
										class="rounded-[3px] border border-aka bg-aka/10 px-2.5 py-1 text-aka hover:bg-aka hover:text-[#fdfbf5] disabled:opacity-50"
									>
										{hintBusy() ? 'Evaluando…' : 'Evaluar'}
									</button>
									<button
										type="button"
										onClick={resetBoard}
										class="rounded-[3px] border border-border px-2.5 py-1 text-muted-foreground hover:border-aka hover:text-foreground"
									>
										Reiniciar
									</button>
								</div>
							</div>

							{/* Bot / Coach & Sparring selector */}
							<div class="space-y-2 rounded-[3px] border border-border bg-background/50 p-3 font-mono text-xs">
								<div class="flex flex-wrap items-center justify-between gap-2">
									<label class="flex items-center gap-2 text-[11px] text-muted-foreground">
										<span>Bot / Coach:</span>
										<select
											value={selectedRivalId()}
											onChange={(e) => setSelectedRivalId(e.currentTarget.value as RivalId)}
											class="rounded-[3px] border border-border bg-background px-2 py-1 text-xs text-foreground"
										>
											<For each={RIVAL_CATEGORIES}>
												{(cat) => (
													<optgroup label={`${cat.label} (${cat.eloRange})`}>
														<For each={RIVALS.filter((r) => r.category === cat.id)}>
															{(r) => (
																<option value={r.id}>
																	{r.shortName} ({r.elo})
																</option>
															)}
														</For>
													</optgroup>
												)}
											</For>
										</select>
									</label>

									<Show
										when={sparringActive()}
										fallback={
											<div class="flex items-center gap-1">
												<button
													type="button"
													onClick={() => startSparringHere()}
													class="rounded-[3px] border border-aka bg-aka/10 px-2.5 py-1 text-[11px] text-aka hover:bg-aka hover:text-[#fdfbf5]"
												>
													Jugar desde acá
												</button>
												<button
													type="button"
													onClick={() => startSparringHere(boardState().turn === 'w' ? 'b' : 'w')}
													class="rounded-[3px] border border-border px-2 py-1 text-[10px] text-muted-foreground hover:border-aka"
													title="Jugar con el bando contrario al turno actual"
												>
													{boardState().turn === 'w' ? 'vs B' : 'vs N'}
												</button>
											</div>
										}
									>
										<div class="flex items-center gap-1.5">
											<button
												type="button"
												onClick={undoSparringMove}
												disabled={sparringBusy() || sparringMoves().length === 0}
												class="rounded-[3px] border border-border px-2 py-1 text-[10.5px] hover:border-aka disabled:opacity-40"
											>
												Deshacer
											</button>
											<button
												type="button"
												onClick={exitSparringToGame}
												class="rounded-[3px] border border-aka/50 bg-aka/10 px-2 py-1 text-[10.5px] text-aka hover:bg-aka hover:text-[#fdfbf5]"
											>
												Salir sparring
											</button>
										</div>
									</Show>
								</div>

								<Show when={sparringActive()}>
									<div class="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px]">
										<span class="text-emerald-400">
											Sparring vs {selectedRival().shortName} · Jugás con{' '}
											{sparringColor() === 'w' ? 'Blancas' : 'Negras'}
											{sparringBusy() ? ' · pensando…' : ''}
										</span>
										<Show when={sparringMoves().length > 0}>
											<span class="text-[10.5px] text-muted-foreground">
												Variante: {sparringMoves().join(' ')}
											</span>
										</Show>
									</div>
								</Show>
							</div>

							<Show when={evalInfo()}>
								{(ev) => (
									<div class="space-y-1.5 rounded-[3px] border border-border bg-background/60 p-2.5 font-mono text-xs">
										<div class="flex items-center justify-between">
											<span class="text-[10.5px] uppercase text-muted-foreground">
												Evaluación Stockfish {liveBusy() ? '· calculando…' : ''}
											</span>
											<span class="font-semibold text-foreground">
												{ev().scoreText} · mejor: <span class="text-aka">{ev().bestMove}</span>
											</span>
										</div>
										<div class="h-2 w-full overflow-hidden rounded-full bg-[#241f1a]">
											<div
												class="h-full bg-[#e9dcc0] transition-all duration-300"
												style={{ width: `${ev().whitePct}%` }}
											/>
										</div>
										<Show when={liveLinesView().length > 0}>
											<div class="space-y-1 pt-1">
												<For each={liveLinesView()}>
													{(line) => (
														<button
															type="button"
															onClick={() => {
																const uci = line.firstMoveUci;
																if (uci.length >= 4) {
																	setHintArrow({
																		from: uci.slice(0, 2) as Square,
																		to: uci.slice(2, 4) as Square,
																		color: 'green',
																	});
																}
															}}
															class="flex w-full items-center gap-2 rounded-[2px] px-1.5 py-0.5 text-left text-[11px] hover:bg-secondary/60"
														>
															<span class="w-12 shrink-0 font-semibold text-aka">
																{line.scoreText}
															</span>
															<span class="truncate text-muted-foreground">
																{line.pvSan.join(' ')}
															</span>
														</button>
													)}
												</For>
											</div>
										</Show>
									</div>
								)}
							</Show>

							<Show when={coachNote()}>
								{(note) => (
									<div
										class={`space-y-1 rounded-[3px] border p-3 font-mono text-xs ${
											note().tone === 'blunder'
												? 'border-aka/50 bg-aka/10'
												: note().tone === 'warning'
													? 'border-amber-400/40 bg-amber-400/10'
													: note().tone === 'praise'
														? 'border-emerald-500/40 bg-emerald-500/10'
														: 'border-border bg-background/50'
										}`}
									>
										<div class="flex items-center justify-between gap-2">
											<span class="font-semibold text-foreground">{note().headline}</span>
											<span class="rounded-[2px] border border-border bg-background/60 px-1.5 py-0.5 text-[10px] text-muted-foreground">
												{selectedRival().monogram} · {selectedRival().elo}
											</span>
										</div>
										<p class="text-[11.5px] leading-relaxed text-foreground/90">
											{note().explanation}
										</p>
									</div>
								)}
							</Show>

							<div class="space-y-2">
								<label class="block font-mono text-[10.5px] text-muted-foreground uppercase">
									Cargar PGN
									<textarea
										rows={3}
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

							<Show when={pgnMeta()}>
								{(meta) => (
									<div class="rounded-[3px] border border-border bg-background/40 px-3 py-2 font-mono text-[11px]">
										<div class="flex items-center justify-between gap-2">
											<span class="font-semibold text-foreground">
												{meta().white} vs {meta().black}
											</span>
											<span class="rounded-[2px] border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">
												{meta().result}
											</span>
										</div>
										<Show when={meta().opening}>
											<p class="mt-0.5 text-[10px] text-muted-foreground">{meta().opening}</p>
										</Show>
									</div>
								)}
							</Show>

							<Show when={plies().length > 0}>
								<div class="space-y-2 border-t border-border pt-3">
									<div class="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
										<span>
											Jugada {plyIndex() + 1} / {plies().length}
										</span>
										<div class="flex flex-wrap items-center gap-1">
											<Show
												when={reviewBusy()}
												fallback={
													<button
														type="button"
														onClick={() => void runGameReview()}
														class="rounded-[2px] border border-aka bg-aka/10 px-2 py-0.5 text-aka hover:bg-aka hover:text-[#fdfbf5]"
													>
														Analizar partida
													</button>
												}
											>
												<button
													type="button"
													onClick={stopGameReview}
													class="rounded-[2px] border border-aka bg-aka px-2 py-0.5 text-[#fdfbf5]"
												>
													Detener ({reviewProgress().done}/{reviewProgress().total})
												</button>
											</Show>
											<Show when={gameReview()}>
												<button
													type="button"
													onClick={jumpToNextIssue}
													class="rounded-[2px] border border-border px-2 py-0.5 hover:border-aka"
												>
													Siguiente error
												</button>
											</Show>
											<button type="button" onClick={() => jumpToPly(-1)} class="rounded-[2px] border border-border px-2 py-0.5 hover:border-aka" title="Inicio">⏮</button>
											<button type="button" onClick={() => jumpToPly(Math.max(-1, plyIndex() - 1))} class="rounded-[2px] border border-border px-2 py-0.5 hover:border-aka" title="Anterior">←</button>
											<button type="button" onClick={() => jumpToPly(Math.min(plies().length - 1, plyIndex() + 1))} class="rounded-[2px] border border-border px-2 py-0.5 hover:border-aka" title="Siguiente">→</button>
											<button type="button" onClick={() => jumpToPly(plies().length - 1)} class="rounded-[2px] border border-border px-2 py-0.5 hover:border-aka" title="Final">⏭</button>
										</div>
									</div>

									<Show when={gameReview()}>
										{(rev) => (
											<div class="grid grid-cols-2 gap-2 rounded-[3px] border border-border bg-background/50 p-2 font-mono text-[10.5px]">
												<div>
													<div class="font-semibold text-foreground">
														Blancas · {rev().whiteAccuracy}%
													</div>
													<div class="text-muted-foreground">
														?! {rev().counts.w.inaccuracy} · ? {rev().counts.w.mistake} · ?? {rev().counts.w.blunder}
													</div>
												</div>
												<div>
													<div class="font-semibold text-foreground">
														Negras · {rev().blackAccuracy}%
													</div>
													<div class="text-muted-foreground">
														?! {rev().counts.b.inaccuracy} · ? {rev().counts.b.mistake} · ?? {rev().counts.b.blunder}
													</div>
												</div>
											</div>
										)}
									</Show>

									<div class="max-h-56 overflow-y-auto rounded-[3px] border border-border bg-background/40 font-mono text-xs">
										<For each={plyPairs()}>
											{(pair) => {
												const wRev = () => gameReview()?.plies[pair.whiteIdx];
												const bRev = () => gameReview()?.plies[pair.blackIdx];
												return (
													<div class="grid grid-cols-[32px_1fr_1fr] items-center border-b border-border/40 px-2 py-1 last:border-b-0 odd:bg-secondary/25">
														<span class="text-[10.5px] text-muted-foreground">{pair.number}.</span>
														<button
															type="button"
															onClick={() => jumpToPly(pair.whiteIdx)}
															title={pair.white?.spentSec !== null && pair.white?.spentSec !== undefined ? `Tiempo: ${pair.white.spentSec}s` : undefined}
															class={`flex items-center justify-between gap-1 rounded-[2px] px-1.5 py-0.5 text-left ${
																plyIndex() === pair.whiteIdx
																	? 'bg-aka text-[#fdfbf5] font-semibold'
																	: 'text-foreground hover:bg-secondary/60'
															}`}
														>
															<span class="flex items-center gap-1">
																<span>{pair.white?.san ?? ''}</span>
																<Show when={wRev()}>
																	{(r) => (
																		<span class={`rounded-[2px] border px-1 text-[9px] ${QUALITY_META[r().quality].badgeClass}`}>
																			{QUALITY_META[r().quality].symbol}
																		</span>
																	)}
																</Show>
															</span>
															<Show when={pair.white?.spentSec !== null && pair.white?.spentSec !== undefined}>
																<span class={`text-[9.5px] ${plyIndex() === pair.whiteIdx ? 'text-[#fdfbf5]/80' : 'text-muted-foreground/75'}`}>
																	{pair.white?.spentSec}s
																</span>
															</Show>
														</button>
														<Show when={pair.black} fallback={<span />}>
															{(b) => (
																<button
																	type="button"
																	onClick={() => jumpToPly(pair.blackIdx)}
																	title={b().spentSec !== null ? `Tiempo: ${b().spentSec}s` : undefined}
																	class={`flex items-center justify-between gap-1 rounded-[2px] px-1.5 py-0.5 text-left ${
																		plyIndex() === pair.blackIdx
																			? 'bg-aka text-[#fdfbf5] font-semibold'
																			: 'text-foreground hover:bg-secondary/60'
																	}`}
																>
																	<span class="flex items-center gap-1">
																		<span>{b().san}</span>
																		<Show when={bRev()}>
																			{(r) => (
																				<span class={`rounded-[2px] border px-1 text-[9px] ${QUALITY_META[r().quality].badgeClass}`}>
																					{QUALITY_META[r().quality].symbol}
																				</span>
																			)}
																		</Show>
																	</span>
																	<Show when={b().spentSec !== null}>
																		<span class={`text-[9.5px] ${plyIndex() === pair.blackIdx ? 'text-[#fdfbf5]/80' : 'text-muted-foreground/75'}`}>
																			{b().spentSec}s
																		</span>
																	</Show>
																</button>
															)}
														</Show>
													</div>
												);
											}}
										</For>
									</div>
								</div>
							</Show>
						</div>
					</Show>

					<Show when={tab() === 'chesscom'}>
						<div class="space-y-4">
							<h2 class="font-mincho text-lg font-semibold">Chess.com · Datos y Partidas</h2>
							<div class="flex gap-2">
								<input
									type="text"
									value={chessComUser()}
									onInput={(e) => setChessComUser(e.currentTarget.value)}
									onKeyDown={(e) => {
										if (e.key === 'Enter') void handleSyncChessCom(false);
									}}
									placeholder="Tu usuario de Chess.com"
									class="flex-1 rounded-[3px] border border-border bg-background px-2.5 py-1.5 font-mono text-xs"
								/>
								<button
									type="button"
									disabled={chessComLoading()}
									onClick={() => void handleSyncChessCom(false)}
									class="rounded-[3px] bg-aka px-3 py-1.5 font-mono text-[11px] font-semibold text-[#fdfbf5] disabled:opacity-50"
								>
									{chessComLoading() ? 'Cargando…' : 'Traer datos'}
								</button>
							</div>
							<Show when={syncStatus()}>
								<p class="font-mono text-[11px] text-muted-foreground">{syncStatus()}</p>
							</Show>

							<Show when={chessComProfile()}>
								{(profile) => (
									<div class="flex items-center justify-between gap-3 rounded-[3px] border border-border bg-background/50 p-3 font-mono text-xs">
										<div class="flex min-w-0 items-center gap-3">
											<Show when={profile().avatar}>
												{(avatarUrl) => (
													<img
														src={avatarUrl()}
														alt={profile().username}
														class="size-10 rounded-[3px] border border-border object-cover"
													/>
												)}
											</Show>
											<div class="min-w-0">
												<div class="flex items-center gap-1.5">
													<Show when={profile().title}>
														<span class="rounded-[2px] bg-aka px-1.5 py-0.5 text-[9.5px] font-bold text-[#fdfbf5]">
															{profile().title}
														</span>
													</Show>
													<span class="truncate font-semibold text-foreground">{profile().username}</span>
													<Show when={profile().countryCode}>
														<span class="rounded-[2px] border border-border px-1 text-[9.5px] text-muted-foreground">
															{profile().countryCode}
														</span>
													</Show>
												</div>
												<Show when={profile().name}>
													<p class="truncate text-[10.5px] text-muted-foreground">{profile().name}</p>
												</Show>
											</div>
										</div>
										<a
											href={profile().url}
											target="_blank"
											rel="noopener noreferrer"
											class="shrink-0 rounded-[3px] border border-border px-2.5 py-1 text-[10.5px] text-muted-foreground hover:border-aka hover:text-foreground"
										>
											Perfil ↗
										</a>
									</div>
								)}
							</Show>

							<Show when={chessComStats()}>
								{(stats) => (
									<div class="space-y-2 font-mono text-xs">
										<div class="grid grid-cols-3 gap-2">
											<For
												each={[
													{ label: 'Rápidas', data: stats().rapid },
													{ label: 'Blitz', data: stats().blitz },
													{ label: 'Bullet', data: stats().bullet },
												]}
											>
												{(item) => (
													<div class="rounded-[3px] border border-border bg-background/50 p-2.5">
														<p class="text-[10px] uppercase text-muted-foreground">{item.label}</p>
														<Show
															when={item.data}
															fallback={<p class="mt-1 text-sm text-muted-foreground">—</p>}
														>
															{(d) => (
																<>
																	<p class="mt-0.5 text-base font-bold text-foreground">{d().rating}</p>
																	<p class="text-[10px] text-muted-foreground">
																		{d().win}G · {d().draw}E · {d().loss}P
																	</p>
																</>
															)}
														</Show>
													</div>
												)}
											</For>
										</div>

										<Show when={stats().tactics || stats().puzzleRushBest !== undefined}>
											<div class="grid grid-cols-2 gap-2">
												<Show when={stats().tactics}>
													{(tac) => (
														<div class="rounded-[3px] border border-border bg-background/50 p-2.5">
															<p class="text-[10px] uppercase text-muted-foreground">Tácticas</p>
															<p class="mt-0.5 text-sm font-bold text-foreground">
																{tac().highest ?? tac().current ?? '—'}
																<Show when={tac().highest}>
																	<span class="ml-1 text-[10px] font-normal text-muted-foreground">máx</span>
																</Show>
															</p>
														</div>
													)}
												</Show>
												<Show when={stats().puzzleRushBest !== undefined}>
													<div class="rounded-[3px] border border-border bg-background/50 p-2.5">
														<p class="text-[10px] uppercase text-muted-foreground">Puzzle Rush</p>
														<p class="mt-0.5 text-sm font-bold text-foreground">
															{stats().puzzleRushBest} <span class="text-[10px] font-normal text-muted-foreground">mejor</span>
														</p>
													</div>
												</Show>
											</div>
										</Show>
									</div>
								)}
							</Show>

							<Show when={chessComGames().length > 0}>
								<div class="space-y-2 border-t border-border pt-3">
									<p class="font-mono text-[10.5px] uppercase text-muted-foreground">
										Partidas del mes ({chessComGames().length})
									</p>
									<div class="max-h-72 space-y-1.5 overflow-y-auto pr-1">
										<For each={chessComGames().slice(0, 20)}>
											{(game) => {
												const opponent = game.playerColor === 'w' ? game.blackUser : game.whiteUser;
												const opponentRating = game.playerColor === 'w' ? game.blackRating : game.whiteRating;
												const resultText =
													game.playerResult === 'win'
														? 'Victoria'
														: game.playerResult === 'draw'
															? 'Tablas'
															: 'Derrota';
												const resultCls =
													game.playerResult === 'win'
														? 'border-emerald-500/50 text-emerald-400'
														: game.playerResult === 'draw'
															? 'border-border text-muted-foreground'
															: 'border-aka/50 text-aka';

												return (
													<div class="flex items-center justify-between gap-2 rounded-[3px] border border-border bg-background/40 px-2.5 py-2 font-mono text-xs">
														<div class="min-w-0">
															<div class="flex items-center gap-1.5">
																<span class={`rounded-[2px] border px-1.5 py-0.5 text-[9.5px] ${resultCls}`}>
																	{resultText}
																</span>
																<span class="truncate font-semibold text-foreground">
																	vs {opponent} ({opponentRating})
																</span>
															</div>
															<p class="mt-0.5 text-[10px] text-muted-foreground">
																{game.playerColor === 'w' ? 'Blancas' : 'Negras'} · {game.timeClass} · {game.terminationLabel}
																{game.accuracy !== undefined ? ` · ${game.accuracy.toFixed(1)}%` : ''}
															</p>
															<Show when={game.openingName}>
																<p class="truncate text-[10px] text-muted-foreground/85">{game.openingName}</p>
															</Show>
														</div>
														<div class="flex shrink-0 items-center gap-1.5">
															<Show when={game.url}>
																<a
																	href={game.url}
																	target="_blank"
																	rel="noopener noreferrer"
																	class="rounded-[3px] border border-border px-2 py-1 text-[10.5px] text-muted-foreground hover:border-aka hover:text-foreground"
																	title="Abrir en Chess.com"
																>
																	Ver ↗
																</a>
															</Show>
															<button
																type="button"
																onClick={() => analyzeChessComGame(game)}
																class="rounded-[3px] border border-border px-2.5 py-1 text-[10.5px] hover:border-aka hover:text-foreground"
															>
																Analizar
															</button>
														</div>
													</div>
												);
											}}
										</For>
									</div>
								</div>
							</Show>
						</div>
					</Show>

					<Show when={tab() === 'repaso'}>
						<div class="space-y-4">
							<h2 class="font-mincho text-lg font-semibold">Análisis de partidas y Repaso</h2>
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
									Guardar posición actual para repasar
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
									Guardar en Repaso
								</button>
							</div>

							<div class="space-y-2">
								<p class="font-mono text-[10.5px] text-muted-foreground uppercase">
									Posiciones guardadas ({scars().length})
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
													onClick={() => loadFenPosition(scar.fen, `Repasando posición: ${scar.note}`)}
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
							{/* Level selector */}
							<div class="space-y-2">
								<p class="font-mono text-[10.5px] text-muted-foreground uppercase">Nivel de estudio</p>
								<div class="grid grid-cols-3 gap-1.5 font-mono text-[11px]">
									<For each={DRILL_LEVELS}>
										{(lvl) => (
											<button
												type="button"
												aria-pressed={drillLevel() === lvl.id}
												onClick={() => changeDrillLevel(lvl.id)}
												class={`rounded-[3px] border px-2 py-1.5 text-center transition-colors ${
													drillLevel() === lvl.id
														? 'border-aka bg-aka/15 font-semibold text-foreground'
														: 'border-border bg-background/40 text-muted-foreground hover:border-aka'
												}`}
											>
												<span class="block">{lvl.label}</span>
												<span class="block text-[9.5px] text-muted-foreground">{lvl.eloRange}</span>
											</button>
										)}
									</For>
								</div>
							</div>

							<div class="space-y-2 border-t border-border pt-4">
								<h2 class="font-mincho text-lg font-semibold">
									Aperturas ({DRILL_LEVELS.find((l) => l.id === drillLevel())?.eloRange})
								</h2>
								<For each={filteredOpenings()}>
									{(op) => (
										<div class="rounded-[3px] border border-border bg-background/40 p-2.5 transition-colors hover:border-aka">
											<button
												type="button"
												onClick={() => startOpening(op)}
												class="block w-full text-left"
											>
												<div class="flex items-center justify-between gap-2">
													<p class="font-mincho text-sm font-semibold">{op.name}</p>
													<span class="font-mono text-[10px] text-muted-foreground">
														{op.color === 'w' ? 'Blancas' : 'Negras'}
													</span>
												</div>
												<p class="mt-0.5 text-xs text-muted-foreground">{op.plan}</p>
											</button>
											<div class="mt-2 flex gap-2">
												<button
													type="button"
													onClick={() => executeKeyOpeningMove(op)}
													class="rounded-[2px] border border-border px-2 py-0.5 font-mono text-[10px] text-muted-foreground hover:border-aka hover:text-foreground"
												>
													Ver jugada clave
												</button>
											</div>
										</div>
									)}
								</For>
							</div>

							<div class="space-y-2 border-t border-border pt-4">
								<h3 class="font-mincho text-base font-semibold">Estrategia · Elegí el plan</h3>
								<div class="flex flex-wrap gap-1.5">
									<For each={filteredStrategies()}>
										{(st) => (
											<button
												type="button"
												onClick={() => {
													setActiveStrategy(st);
													setStrategyChoice(null);
													loadFenPosition(st.fen, `Estrategia: ${st.title}`);
												}}
												class={`rounded-[2px] border px-2 py-1 font-mono text-[10.5px] transition-colors ${
													activeStrategy().id === st.id
														? 'border-aka bg-aka/10 text-foreground'
														: 'border-border text-muted-foreground hover:border-aka'
												}`}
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
												onClick={() => selectStrategyOption(idx())}
												class={`block w-full rounded-[3px] border p-2 text-left text-xs transition-colors ${
													strategyChoice() === idx()
														? idx() === activeStrategy().correctIndex
															? 'border-emerald-500 bg-emerald-500/10'
															: 'border-aka bg-aka/10'
														: 'border-border hover:border-muted-foreground'
												}`}
											>
												{opt.label}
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
