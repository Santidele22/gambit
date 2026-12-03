import { Chess } from 'chess.js';

export interface ParsedPly {
	ply: number;
	san: string;
	uci: string;
	fenBefore: string;
	fenAfter: string;
	color: 'w' | 'b';
	clockSec: number | null;
	spentSec: number | null;
	isRush: boolean;
}

export interface PgnMetadata {
	white: string;
	black: string;
	result: string;
	event: string;
	opening: string;
}

export function parsePgnMetadata(pgn: string): PgnMetadata {
	const loader = new Chess();
	loader.loadPgn(pgn);
	const headers = loader.getHeaders();
	return {
		white: headers.White || 'Blancas',
		black: headers.Black || 'Negras',
		result: headers.Result || '*',
		event: headers.Event || '',
		opening: headers.Opening || headers.ECO || '',
	};
}

export interface LocalScar {
	id: string;
	fen: string;
	bestMoveUci: string;
	playedMoveUci: string;
	note: string;
	easeFactor: number;
	intervalDays: number;
	reps: number;
	nextReviewAt: string;
}

const CLK_RE = /\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/g;

export function parseClockTags(pgn: string): Array<number | null> {
	const results: Array<number | null> = [];
	let match: RegExpExecArray | null;
	while ((match = CLK_RE.exec(pgn)) !== null) {
		const hours = Number(match[1]);
		const mins = Number(match[2]);
		const secs = Math.floor(Number(match[3]));
		results.push(hours * 3600 + mins * 60 + secs);
	}
	return results;
}

/**
 * Parses a PGN into per-ply snapshots with `[%clk]` remaining times,
 * time spent per move, and rush-move flags (moved in <= 3s with >= 3 min left).
 */
export function parsePgnWithClocks(pgn: string): ParsedPly[] {
	const loader = new Chess();
	loader.loadPgn(pgn);
	const verbose = loader.history({ verbose: true });
	const clocks = parseClockTags(pgn);

	const replay = new Chess();
	let prevWhiteClk: number | null = null;
	let prevBlackClk: number | null = null;

	return verbose.map((move, idx) => {
		const fenBefore = replay.fen();
		replay.move(move);
		const fenAfter = replay.fen();
		const clk = clocks[idx] ?? null;

		let spentSec: number | null = null;
		if (clk !== null) {
			const prev = move.color === 'w' ? prevWhiteClk : prevBlackClk;
			if (prev !== null && prev >= clk) {
				spentSec = prev - clk;
			}
			if (move.color === 'w') prevWhiteClk = clk;
			else prevBlackClk = clk;
		}

		const isRush = spentSec !== null && clk !== null && spentSec <= 3 && clk >= 180;

		return {
			ply: idx + 1,
			san: move.san,
			uci: `${move.from}${move.to}${move.promotion ?? ''}`,
			fenBefore,
			fenAfter,
			color: move.color,
			clockSec: clk,
			spentSec,
			isRush,
		};
	});
}

export function reviewLocalScar(
	scar: LocalScar,
	quality: number,
	now: Date = new Date(),
): LocalScar {
	const q = Math.max(0, Math.min(5, Math.round(quality)));
	let { easeFactor, intervalDays, reps } = scar;
	if (q < 3) {
		reps = 0;
		intervalDays = 1;
	} else {
		intervalDays = reps === 0 ? 1 : reps === 1 ? 3 : Math.max(1, Math.round(intervalDays * easeFactor));
		reps += 1;
	}
	easeFactor = Math.max(
		1.3,
		Number((easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2)),
	);
	const nextReviewAt = new Date(now.getTime() + intervalDays * 86_400_000).toISOString();
	return { ...scar, easeFactor, intervalDays, reps, nextReviewAt };
}
