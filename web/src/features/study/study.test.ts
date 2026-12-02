import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { ENDGAME_DRILLS, OPENING_DRILLS, STRATEGY_DRILLS, TACTIC_DRILLS } from './catalog';
import { parsePgnWithClocks, reviewLocalScar, type LocalScar } from './pgnClock';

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
});
