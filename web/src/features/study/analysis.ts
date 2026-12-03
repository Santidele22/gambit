import { Chess, type Square } from 'chess.js';
import type { ChessRival, RivalCategory } from '../chess/rivals';
import type { CandidateMove } from '../chess/uci';

export type MoveQuality = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export interface QualityMeta {
	symbol: string;
	label: string;
	badgeClass: string;
}

export const QUALITY_META: Record<MoveQuality, QualityMeta> = {
	best: {
		symbol: '✓',
		label: 'Mejor jugada',
		badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400',
	},
	good: {
		symbol: '·',
		label: 'Buena',
		badgeClass: 'border-border bg-secondary/40 text-muted-foreground',
	},
	inaccuracy: {
		symbol: '?!',
		label: 'Imprecisión',
		badgeClass: 'border-amber-400/40 bg-amber-400/15 text-amber-300',
	},
	mistake: {
		symbol: '?',
		label: 'Error',
		badgeClass: 'border-orange-500/40 bg-orange-500/15 text-orange-400',
	},
	blunder: {
		symbol: '??',
		label: 'Error grave',
		badgeClass: 'border-aka/50 bg-aka/20 text-aka',
	},
};

export interface PlyReview {
	plyIndex: number;
	san: string;
	uci: string;
	color: 'w' | 'b';
	evalAfterWhiteCp: number;
	mateIn: number | null;
	evalDropCp: number;
	bestMoveUci: string;
	bestMoveSan: string;
	quality: MoveQuality;
	lines: CandidateMove[];
}

export interface GameReviewSummary {
	whiteAccuracy: number;
	blackAccuracy: number;
	counts: Record<'w' | 'b', Record<MoveQuality, number>>;
	plies: PlyReview[];
}

export type CoachTone = 'praise' | 'hint' | 'warning' | 'blunder';

export interface BotCoachNote {
	tone: CoachTone;
	headline: string;
	explanation: string;
	bestMoveSan: string;
	pvSan: string[];
}

export interface BotCoachInput {
	rival: ChessRival;
	fenBefore: string;
	fenAfter: string;
	playedSan?: string;
	bestMoveUci: string;
	lines: CandidateMove[];
	quality?: MoveQuality;
	evalDropCp?: number;
}

const PIECE_VALUES: Record<string, number> = {
	p: 100,
	n: 320,
	b: 330,
	r: 500,
	q: 900,
	k: 0,
};

/**
 * Normalizes a Stockfish score (always relative to side-to-move) to White's perspective in centipawns.
 */
export function normalizeScoreFromWhite(
	scoreCp: number | null,
	mateIn: number | null,
	turn: 'w' | 'b',
): number {
	const sign = turn === 'w' ? 1 : -1;
	if (mateIn !== null) {
		const m = mateIn * sign;
		return m >= 0 ? 10000 : -10000;
	}
	return (scoreCp ?? 0) * sign;
}

/**
 * Computes centipawn loss from the mover's perspective (>= 0).
 */
export function computeEvalDropCp(
	evalBeforeWhiteCp: number,
	evalAfterWhiteCp: number,
	moverColor: 'w' | 'b',
): number {
	const beforeMover = moverColor === 'w' ? evalBeforeWhiteCp : -evalBeforeWhiteCp;
	const afterMover = moverColor === 'w' ? evalAfterWhiteCp : -evalAfterWhiteCp;
	return Math.max(0, beforeMover - afterMover);
}

/**
 * Classifies a move based on centipawn loss and whether it matched Stockfish's top choice.
 */
export function classifyMoveQuality(
	evalBeforeWhiteCp: number,
	evalAfterWhiteCp: number,
	moverColor: 'w' | 'b',
	playedUci: string,
	bestUci: string,
): MoveQuality {
	if (playedUci && bestUci && playedUci === bestUci) {
		return 'best';
	}
	const loss = computeEvalDropCp(evalBeforeWhiteCp, evalAfterWhiteCp, moverColor);
	if (loss <= 15) return 'best';
	if (loss <= 45) return 'good';
	if (loss <= 119) return 'inaccuracy';
	if (loss <= 249) return 'mistake';
	return 'blunder';
}

/**
 * Estimates Lichess/Chess.com-style accuracy percentage [0..100] from per-move centipawn losses.
 */
export function computeAccuracyPct(losses: readonly number[]): number {
	if (losses.length === 0) return 100;
	const capped = losses.map((l) => Math.min(600, Math.max(0, l)));
	const avgLoss = capped.reduce((sum, v) => sum + v, 0) / capped.length;
	const raw = 100 * Math.exp(-0.0038 * avgLoss);
	return Math.round(Math.max(0, Math.min(100, raw)) * 10) / 10;
}

/**
 * Converts a single UCI move to SAN from the given FEN, returning the UCI string on fallback.
 */
export function uciToSan(fen: string, uci: string): string {
	if (!uci || uci.length < 4) return uci;
	try {
		const c = new Chess(fen);
		const move = c.move({
			from: uci.slice(0, 2) as Square,
			to: uci.slice(2, 4) as Square,
			promotion: uci.length === 5 ? uci[4] : undefined,
		});
		return move ? move.san : uci;
	} catch {
		return uci;
	}
}

/**
 * Converts a UCI PV line into readable SAN moves from the given FEN.
 */
export function formatPvSan(fen: string, pvUci: readonly string[], maxMoves = 5): string[] {
	const result: string[] = [];
	try {
		const c = new Chess(fen);
		for (const uci of pvUci.slice(0, maxMoves)) {
			if (uci.length < 4) break;
			const move = c.move({
				from: uci.slice(0, 2) as Square,
				to: uci.slice(2, 4) as Square,
				promotion: uci.length === 5 ? uci[4] : undefined,
			});
			if (!move) break;
			result.push(move.san);
		}
	} catch {
		// Return whatever was parsed safely before the error.
	}
	return result;
}

function materialScoreWhite(fen: string): number {
	try {
		const c = new Chess(fen);
		let total = 0;
		for (const row of c.board()) {
			for (const sq of row) {
				if (!sq) continue;
				const val = PIECE_VALUES[sq.type] ?? 0;
				total += sq.color === 'w' ? val : -val;
			}
		}
		return total;
	} catch {
		return 0;
	}
}

function voicePrefix(category: RivalCategory, rival: ChessRival): string {
	switch (category) {
		case 'easy':
			return `${rival.shortName} (${rival.elo}) te dice: `;
		case 'good':
			return `${rival.shortName} observa: `;
		case 'im':
			return `MI ${rival.shortName} analiza: `;
		case 'gm':
			return `GM ${rival.shortName} señala: `;
	}
}

/**
 * Generates a contextual Spanish coach explanation for a position or played move,
 * grounded in Stockfish evaluation + chess.js board facts and flavored by the selected bot.
 */
export function buildBotCoachNote(input: BotCoachInput): BotCoachNote {
	const { rival, fenBefore, fenAfter, playedSan, bestMoveUci, lines, quality, evalDropCp = 0 } = input;
	const topLine = lines[0];
	const bestUci = topLine?.move ?? bestMoveUci;
	const bestMoveSan = uciToSan(fenBefore, bestUci);
	const pvSan = formatPvSan(fenBefore, topLine?.pvMoves ?? (bestUci ? [bestUci] : []), 4);
	const prefix = voicePrefix(rival.category, rival);

	let inCheckAfter = false;
	let isMateAfter = false;
	try {
		const afterBoard = new Chess(fenAfter);
		inCheckAfter = afterBoard.inCheck();
		isMateAfter = afterBoard.isCheckmate();
	} catch {
		// Ignore invalid FENs cleanly.
	}

	const matBefore = materialScoreWhite(fenBefore);
	const matAfter = materialScoreWhite(fenAfter);
	const matDiff = Math.abs(matAfter - matBefore);

	// Position-only inspection (no specific played move)
	if (!playedSan || !quality) {
		const mateHint = topLine?.mateIn !== null && topLine?.mateIn !== undefined
			? topLine.mateIn > 0
				? `Hay mate en ${topLine.mateIn} empezando con ${bestMoveSan}.`
				: `Ojo, el rival amenaza mate en ${Math.abs(topLine.mateIn)}; ${bestMoveSan} es la defensa más firme.`
			: `La línea principal pasa por ${bestMoveSan}${pvSan.length > 1 ? ` (${pvSan.join(' ')})` : ''}.`;

		return {
			tone: 'hint',
			headline: `${rival.shortName} · Idea en la posición`,
			explanation: `${prefix}${mateHint}`,
			bestMoveSan,
			pvSan,
		};
	}

	if (isMateAfter) {
		return {
			tone: 'praise',
			headline: `¡Jaque mate con ${playedSan}!`,
			explanation: `${prefix}remataste la partida sin dar respiro.`,
			bestMoveSan,
			pvSan,
		};
	}

	if (quality === 'best') {
		const extra = inCheckAfter
			? ' además dejás al rey rival bajo presión con jaque.'
			: ' mantenés la iniciativa y la mejor coordinación de piezas.';
		return {
			tone: 'praise',
			headline: `✓ ${playedSan} — Precisión total`,
			explanation: `${prefix}exactamente la jugada que pedía la posición;${extra}`,
			bestMoveSan,
			pvSan,
		};
	}

	if (quality === 'good') {
		return {
			tone: 'praise',
			headline: `${playedSan} — Buena jugada`,
			explanation: `${prefix}jugada sólida y práctica. La alternativa del módulo era ${bestMoveSan}.`,
			bestMoveSan,
			pvSan,
		};
	}

	const dropPawns = (evalDropCp / 100).toFixed(1);
	const mateMissed = topLine?.mateIn !== null && topLine?.mateIn !== undefined && topLine.mateIn > 0;

	if (quality === 'inaccuracy') {
		return {
			tone: 'warning',
			headline: `?! ${playedSan} — Imprecisión (-${dropPawns})`,
			explanation: `${prefix}con ${playedSan} cediste algo de control. Era más precisa ${bestMoveSan}${pvSan.length > 1 ? ` siguiendo con ${pvSan.slice(1).join(' ')}` : ''}.`,
			bestMoveSan,
			pvSan,
		};
	}

	if (quality === 'mistake') {
		const reason = matDiff >= 250
			? 'se escapa material o una táctica directa'
			: 'la estructura y actividad de tus piezas quedan comprometidas';
		return {
			tone: 'warning',
			headline: `? ${playedSan} — Error (-${dropPawns})`,
			explanation: `${prefix}cuidado con ${playedSan}: ${reason}. Conviene jugar ${bestMoveSan}.`,
			bestMoveSan,
			pvSan,
		};
	}

	// Blunder
	const blunderReason = mateMissed
		? `había mate forzado en ${topLine!.mateIn} con ${bestMoveSan}`
		: matDiff >= 300
			? `deja material decisivo en el tablero`
			: `abre líneas críticas contra tu posición (-${dropPawns} peones)`;

	return {
		tone: 'blunder',
		headline: `?? ${playedSan} — Error grave`,
		explanation: `${prefix}acá ${playedSan} falla porque ${blunderReason}. La jugada salvadora era ${bestMoveSan}${pvSan.length > 1 ? ` (${pvSan.join(' ')})` : ''}.`,
		bestMoveSan,
		pvSan,
	};
}
