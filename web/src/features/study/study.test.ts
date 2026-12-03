import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import {
	DRILL_LEVELS,
	ENDGAME_DRILLS,
	OPENING_DRILLS,
	STRATEGY_DRILLS,
	TACTIC_DRILLS,
} from './catalog';
import { mapChessComGames, mapChessComProfile, mapChessComStats } from './chessCom';
import {
	parsePgnMetadata,
	parsePgnWithClocks,
	reviewLocalScar,
	type LocalScar,
} from './pgnClock';
import { getRivalById } from '../chess/rivals';
import {
	buildBotCoachNote,
	classifyMoveQuality,
	computeAccuracyPct,
	formatPvSan,
	normalizeScoreFromWhite,
} from './analysis';

describe('study PGN clock parser and SM-2', () => {
	it('extracts %clk timestamps, computes spent seconds, and flags rush moves', () => {
		const pgn = '1. e4 {[%clk 0:10:00]} e5 {[%clk 0:09:58]} 2. Nf3 {[%clk 0:09:58]} Nc6 {[%clk 0:09:40]}';
		const plies = parsePgnWithClocks(pgn);
		expect(plies).toHaveLength(4);
		expect(plies[0].clockSec).toBe(600);
		expect(plies[2].spentSec).toBe(2);
		expect(plies[2].isRush).toBe(true);
		expect(plies[3].spentSec).toBe(18);
		expect(plies[3].isRush).toBe(false);
	});

	it('updates local scar SM-2 intervals', () => {
		const base: LocalScar = {
			id: 's1',
			fen: new Chess().fen(),
			bestMoveUci: 'e2e4',
			playedMoveUci: 'h2h3',
			note: 'Test',
			easeFactor: 2.5,
			intervalDays: 1,
			reps: 0,
			nextReviewAt: '2026-12-02T00:00:00.000Z',
		};
		const r1 = reviewLocalScar(base, 4, new Date('2026-12-02T12:00:00.000Z'));
		expect(r1.reps).toBe(1);
		expect(r1.intervalDays).toBe(1);
		const r2 = reviewLocalScar(r1, 5, new Date('2026-12-02T12:00:00.000Z'));
		expect(r2.reps).toBe(2);
		expect(r2.intervalDays).toBe(3);
	});
});

describe('study drills catalog integrity', () => {
	it('contains valid FENs across endgames, tactics, openings, and strategy', () => {
		for (const item of [...ENDGAME_DRILLS, ...TACTIC_DRILLS, ...OPENING_DRILLS, ...STRATEGY_DRILLS]) {
			expect(() => new Chess(item.fen)).not.toThrow();
		}
	});

	it('provides openings and strategy drills for every level with legal UCI moves', () => {
		for (const level of DRILL_LEVELS) {
			expect(OPENING_DRILLS.some((op) => op.level === level.id)).toBe(true);
			expect(STRATEGY_DRILLS.some((st) => st.level === level.id)).toBe(true);
		}

		for (const op of OPENING_DRILLS) {
			const c = new Chess(op.fen);
			const move = c.move({
				from: op.keyMoveUci.slice(0, 2),
				to: op.keyMoveUci.slice(2, 4),
				promotion: op.keyMoveUci.length === 5 ? op.keyMoveUci[4] : undefined,
			});
			expect(move).toBeTruthy();
		}

		for (const st of STRATEGY_DRILLS) {
			expect(st.correctIndex).toBeGreaterThanOrEqual(0);
			expect(st.correctIndex).toBeLessThan(st.options.length);
			for (const opt of st.options) {
				const c = new Chess(st.fen);
				const move = c.move({
					from: opt.moveUci.slice(0, 2),
					to: opt.moveUci.slice(2, 4),
					promotion: opt.moveUci.length === 5 ? opt.moveUci[4] : undefined,
				});
				expect(move).toBeTruthy();
			}
		}
	});

	it('extracts PGN metadata headers', () => {
		const meta = parsePgnMetadata('[White "Santi"]\n[Black "Philidor"]\n[Result "1-0"]\n\n1. e4 e5 1-0');
		expect(meta.white).toBe('Santi');
		expect(meta.black).toBe('Philidor');
		expect(meta.result).toBe('1-0');
	});

	it('maps Chess.com profile, stats (including tactics), and games with opening & termination', () => {
		const profile = mapChessComProfile({
			username: 'santi',
			name: 'Santi',
			country: 'https://api.chess.com/pub/country/AR',
			avatar: 'https://images.chesscomfiles.com/avatar.jpg',
		});
		expect(profile?.countryCode).toBe('AR');
		expect(profile?.url).toBe('https://www.chess.com/member/santi');

		const stats = mapChessComStats({
			chess_rapid: { last: { rating: 1120 }, best: { rating: 1180 }, record: { win: 12, loss: 8, draw: 2 } },
			chess_blitz: { last: { rating: 980 }, record: { win: 5, loss: 7, draw: 0 } },
			tactics: { highest: { rating: 1650 }, last: { rating: 1580 } },
			puzzle_rush: { best: { score: 24 } },
		});
		expect(stats.rapid).toEqual({ rating: 1120, best: 1180, win: 12, loss: 8, draw: 2 });
		expect(stats.blitz?.rating).toBe(980);
		expect(stats.bullet).toBeUndefined();
		expect(stats.tactics).toEqual({ highest: 1650, current: 1580 });
		expect(stats.puzzleRushBest).toBe(24);

		const games = mapChessComGames(
			[
				{
					url: 'https://chess.com/game/1',
					pgn: '1. e4 e5',
					eco: 'https://www.chess.com/openings/Italian-Game-Giuoco-Piano-4.c3',
					time_class: 'rapid',
					end_time: 1000,
					white: { username: 'Santi', rating: 1100, result: 'win' },
					black: { username: 'Rival1', rating: 1090, result: 'checkmated' },
				},
				{
					url: 'https://chess.com/game/2',
					pgn: '1. d4 d5',
					time_class: 'blitz',
					end_time: 2000,
					white: { username: 'Rival2', rating: 1000, result: 'agreed' },
					black: { username: 'santi', rating: 995, result: 'agreed' },
					accuracies: { white: 82.5, black: 84.1 },
				},
			],
			'santi',
		);
		expect(games).toHaveLength(2);
		expect(games[0].id).toBe('https://chess.com/game/2');
		expect(games[0].playerColor).toBe('b');
		expect(games[0].playerResult).toBe('draw');
		expect(games[0].terminationLabel).toBe('Mutuo acuerdo');
		expect(games[0].accuracy).toBe(84.1);
		expect(games[1].playerColor).toBe('w');
		expect(games[1].playerResult).toBe('win');
		expect(games[1].terminationLabel).toBe('Jaque mate');
		expect(games[1].openingName).toBe('Italian Game Giuoco Piano');
	});
});

describe('study game review classification, PV formatting, and bot coach', () => {
	it('normalizes Stockfish centipawn and mate scores to White perspective', () => {
		expect(normalizeScoreFromWhite(120, null, 'w')).toBe(120);
		expect(normalizeScoreFromWhite(120, null, 'b')).toBe(-120);
		expect(normalizeScoreFromWhite(null, 2, 'w')).toBe(10000);
		expect(normalizeScoreFromWhite(null, 2, 'b')).toBe(-10000);
		expect(normalizeScoreFromWhite(null, -3, 'b')).toBe(10000);
	});

	it('classifies move quality by centipawn loss and best-move match', () => {
		expect(classifyMoveQuality(40, 35, 'w', 'e2e4', 'e2e4')).toBe('best');
		expect(classifyMoveQuality(40, 10, 'w', 'd2d4', 'e2e4')).toBe('good');
		expect(classifyMoveQuality(50, -30, 'w', 'a2a3', 'e2e4')).toBe('inaccuracy');
		expect(classifyMoveQuality(50, -130, 'w', 'f2f3', 'e2e4')).toBe('mistake');
		expect(classifyMoveQuality(50, -300, 'w', 'g2g4', 'e2e4')).toBe('blunder');
		// Black losing 300cp means White eval went from -50 to +250
		expect(classifyMoveQuality(-50, 250, 'b', 'f7f6', 'e7e5')).toBe('blunder');
	});

	it('computes bounded accuracy percentages from centipawn losses', () => {
		expect(computeAccuracyPct([])).toBe(100);
		expect(computeAccuracyPct([0, 0, 5])).toBeGreaterThanOrEqual(98);
		expect(computeAccuracyPct([0, 0, 5])).toBeLessThanOrEqual(100);
		expect(computeAccuracyPct([300, 400])).toBeLessThan(35);
		expect(computeAccuracyPct([2000])).toBeGreaterThanOrEqual(0);
	});

	it('formats UCI PV sequences into readable SAN moves from a FEN', () => {
		const startFen = new Chess().fen();
		expect(formatPvSan(startFen, ['e2e4', 'e7e5', 'g1f3', 'b8c6'], 3)).toEqual([
			'e4',
			'e5',
			'Nf3',
		]);
		expect(formatPvSan(startFen, ['e2e4', 'invalid_move'], 4)).toEqual(['e4']);
	});

	it('builds Spanish bot coach notes for blunders, missed mates, and best moves', () => {
		const faustino = getRivalById('faustino');
		const santi = getRivalById('santi');

		const blunderNote = buildBotCoachNote({
			rival: faustino,
			fenBefore: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
			fenAfter: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
			playedSan: 'f6?',
			bestMoveUci: 'b8c6',
			lines: [{ multipv: 1, depth: 12, scoreCp: 320, mateIn: null, move: 'b8c6', pvMoves: ['b8c6', 'f1b5'] }],
			quality: 'blunder',
			evalDropCp: 310,
		});
		expect(blunderNote.tone).toBe('blunder');
		expect(blunderNote.bestMoveSan).toBe('Nc6');
		expect(blunderNote.explanation).toContain('Nc6');

		const bestNote = buildBotCoachNote({
			rival: santi,
			fenBefore: new Chess().fen(),
			fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
			playedSan: 'e4',
			bestMoveUci: 'e2e4',
			lines: [{ multipv: 1, depth: 12, scoreCp: 30, mateIn: null, move: 'e2e4', pvMoves: ['e2e4', 'e7e5'] }],
			quality: 'best',
			evalDropCp: 0,
		});
		expect(bestNote.tone).toBe('praise');
		expect(bestNote.headline.length).toBeGreaterThan(0);
	});
});
