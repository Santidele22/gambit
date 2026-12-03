import { describe, expect, it } from 'vitest';
import {
	computeArrowGeometry,
	squareToCenter,
	toggleArrow,
	toggleSquareMark,
} from './annotations';
import {
	evalToWhitePercent,
	formatClockMs,
	formatMoveDurationMs,
	getTimeControlById,
} from './clock';
import { detectOpeningName, toSpanishSan } from './openings';
import { RIVALS, DEFAULT_RIVAL_ID, getRivalById } from './rivals';
import {
	StockfishWorkerEngine,
	buildRivalSetupCommands,
	parseBestMove,
	parseInfoLine,
	selectMoveForRival,
	type CandidateMove,
	type WorkerLike,
} from './uci';
import {
	classifyMoveEvent,
	pickCommentary,
	type CommentaryEvent,
} from './commentary';

describe('chess rivals roster', () => {
	it('starts with Santi at 950 Elo and progresses through real historical and modern masters', () => {
		expect(DEFAULT_RIVAL_ID).toBe('santi');
		const santi = getRivalById('santi');
		expect(santi.name).toBe('Santi');
		expect(santi.elo).toBe(950);

		const ids = RIVALS.map((r) => r.id);
		expect(ids).toEqual([
			'mateo',
			'lucia',
			'santi',
			'ernesto',
			'morphy',
			'menchik',
			'philidor',
			'rubinstein',
			'tal',
			'nezhmetdinov',
			'karpov',
			'gotham',
			'faustino',
			'anand',
			'capablanca',
			'fischer',
			'kasparov',
			'carlsen',
		]);
		expect(getRivalById('capablanca').category).toBe('gm');

		for (let i = 1; i < RIVALS.length; i++) {
			expect(RIVALS[i].elo).toBeGreaterThan(RIVALS[i - 1].elo);
		}
	});

	it('falls back to Santi when an unknown rival id is requested', () => {
		expect(getRivalById('unknown-bot').id).toBe('santi');
	});
});

describe('UCI protocol parsing and move selection', () => {
	it('parses bestmove lines including promotions', () => {
		expect(parseBestMove('bestmove e2e4 ponder e7e5')).toBe('e2e4');
		expect(parseBestMove('bestmove a7a8q')).toBe('a7a8q');
		expect(parseBestMove('bestmove (none)')).toBeNull();
		expect(parseBestMove('info depth 5 score cp 20')).toBeNull();
	});

	it('parses MultiPV info lines with centipawn and mate scores', () => {
		const cp = parseInfoLine(
			'info depth 8 seldepth 11 multipv 2 score cp -45 nodes 1200 pv d7d5 e4d5',
		);
		expect(cp).toEqual({
			multipv: 2,
			depth: 8,
			scoreCp: -45,
			mateIn: null,
			move: 'd7d5',
			pvMoves: ['d7d5', 'e4d5'],
		});

		const mate = parseInfoLine(
			'info depth 12 multipv 1 score mate 3 pv f3f7 e8d8 f7e7',
		);
		expect(mate).toEqual({
			multipv: 1,
			depth: 12,
			scoreCp: 10000,
			mateIn: 3,
			move: 'f3f7',
			pvMoves: ['f3f7', 'e8d8', 'f7e7'],
		});
	});

	it('builds valid UCI setup commands respecting Stockfish 1320 minimum UCI_Elo', () => {
		const santi = getRivalById('santi');
		const santiCmds = buildRivalSetupCommands(santi);
		expect(santiCmds).toContain('setoption name Skill Level value 0');
		expect(santiCmds.some((c) => c.includes('MultiPV value 5'))).toBe(true);
		expect(santiCmds.some((c) => c.includes('UCI_LimitStrength value false'))).toBe(true);

		const kasparov = getRivalById('kasparov');
		const kasparovCmds = buildRivalSetupCommands(kasparov);
		expect(kasparovCmds).toContain('setoption name UCI_LimitStrength value true');
		expect(kasparovCmds).toContain('setoption name UCI_Elo value 2650');
	});

	it('selects suboptimal human-like moves for Santi when rng triggers blunderChance', () => {
		const santi = getRivalById('santi');
		const candidates: CandidateMove[] = [
			{ multipv: 1, depth: 3, scoreCp: 120, mateIn: null, move: 'e7e5' },
			{ multipv: 2, depth: 3, scoreCp: 40, mateIn: null, move: 'c7c5' },
			{ multipv: 3, depth: 3, scoreCp: -30, mateIn: null, move: 'd7d6' },
			{ multipv: 4, depth: 3, scoreCp: -180, mateIn: null, move: 'h7h6' },
		];

		// High rng picks a top move; low rng triggers a human slip among lower candidates
		const solid = selectMoveForRival(santi, candidates, 'e7e5', () => 0.99);
		expect(solid.move).toBe('e7e5');

		const slip = selectMoveForRival(santi, candidates, 'e7e5', () => 0.05);
		expect(['c7c5', 'd7d6', 'h7h6']).toContain(slip.move);
	});

	it('always picks the best move for Kasparov', () => {
		const kasparov = getRivalById('kasparov');
		const candidates: CandidateMove[] = [
			{ multipv: 1, depth: 12, scoreCp: 80, mateIn: null, move: 'c7c5' },
			{ multipv: 2, depth: 12, scoreCp: 20, mateIn: null, move: 'e7e5' },
		];
		expect(selectMoveForRival(kasparov, candidates, 'c7c5', () => 0.01).move).toBe('c7c5');
	});
});

describe('manifesto-aligned commentary engine', () => {
	const coreEvents: CommentaryEvent[] = [
		'greeting',
		'opening',
		'player_capture',
		'bot_capture',
		'player_check',
		'bot_check',
		'player_castle',
		'player_blunder',
		'undo_move',
		'player_win',
		'bot_win',
		'draw',
		'quiet',
	];

	it('provides non-empty Spanish commentary for every rival and core event', () => {
		for (const rival of RIVALS) {
			for (const event of coreEvents) {
				const line = pickCommentary(rival.id, event, 0);
				expect(line.length).toBeGreaterThan(8);
			}
		}
	});

	it('classifies game events with priority: checkmate > draw > check > blunder > capture > castle > opening > quiet', () => {
		expect(
			classifyMoveEvent({
				actor: 'player',
				isCheckmate: true,
				isDraw: false,
				isCheck: true,
				isCapture: false,
				isCastle: false,
				isPromotion: false,
				moveNumber: 25,
				evalDropCp: 0,
			}),
		).toBe('player_win');

		expect(
			classifyMoveEvent({
				actor: 'player',
				isCheckmate: false,
				isDraw: false,
				isCheck: false,
				isCapture: false,
				isCastle: false,
				isPromotion: false,
				moveNumber: 12,
				evalDropCp: 260,
			}),
		).toBe('player_blunder');

		expect(
			classifyMoveEvent({
				actor: 'player',
				isCheckmate: false,
				isDraw: false,
				isCheck: false,
				isCapture: false,
				isCastle: true,
				isPromotion: false,
				moveNumber: 6,
				evalDropCp: 0,
			}),
		).toBe('player_castle');
	});
});

describe('StockfishWorkerEngine serialization', () => {
	it('drains a stopped search bestmove before starting a new game and second search', async () => {
		let goCount = 0;
		const receivedCommands: string[] = [];

		class MockWorker implements WorkerLike {
			onmessage: ((event: MessageEvent) => void) | null = null;
			onerror: ((event: ErrorEvent | Event) => void) | null = null;

			private emit(data: string) {
				this.onmessage?.({ data } as MessageEvent);
			}

			postMessage(cmd: string) {
				receivedCommands.push(cmd);
				if (cmd === 'uci') {
					setTimeout(() => this.emit('uciok'), 1);
				} else if (cmd === 'isready') {
					setTimeout(() => this.emit('readyok'), 1);
				} else if (cmd.startsWith('go ')) {
					goCount += 1;
					const searchNum = goCount;
					if (searchNum === 1) {
						// First search will only emit bestmove after receiving 'stop'.
						return;
					}
					setTimeout(() => {
						this.emit('info depth 6 multipv 1 score cp 35 pv d2d4');
						this.emit('bestmove d2d4');
					}, 5);
				} else if (cmd === 'stop') {
					// Simulate delayed stale bestmove from Search 1 unwinding.
					setTimeout(() => this.emit('bestmove e7e5'), 10);
				}
			}

			terminate() {}
		}

		const engine = new StockfishWorkerEngine('/mock.js', () => new MockWorker());
		const kasparov = getRivalById('kasparov');
		const santi = getRivalById('santi');

		const firstSearch = engine.computeMove('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', kasparov);
		// Let Search 1 start, then cancel and switch rival immediately.
		await new Promise((r) => setTimeout(r, 10));
		engine.stop();
		const resetPromise = engine.newGame(santi);
		const secondSearch = engine.computeMove('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', santi);

		const [firstResult, , secondResult] = await Promise.all([firstSearch, resetPromise, secondSearch]);
		expect(firstResult.move).toBe('e7e5');
		expect(secondResult.move).toBe('d2d4');
		expect(receivedCommands.indexOf('stop')).toBeLessThan(receivedCommands.indexOf('ucinewgame'));

		engine.dispose();
	});

	it('analyzes a position at full strength with MultiPV lines and pvMoves', async () => {
		const receivedCommands: string[] = [];

		class MockAnalyzeWorker implements WorkerLike {
			onmessage: ((event: MessageEvent) => void) | null = null;
			onerror: ((event: ErrorEvent) => void) | null = null;

			postMessage(message: string) {
				receivedCommands.push(message);
				if (message === 'uci') {
					setTimeout(() => this.onmessage?.({ data: 'uciok' } as MessageEvent), 0);
				} else if (message === 'isready') {
					setTimeout(() => this.onmessage?.({ data: 'readyok' } as MessageEvent), 0);
				} else if (message.startsWith('go ')) {
					setTimeout(() => {
						this.onmessage?.({
							data: [
								'info depth 12 multipv 1 score cp 35 pv e2e4 e7e5 g1f3',
								'info depth 12 multipv 2 score cp 28 pv d2d4 d7d5 c2c4',
								'info depth 12 multipv 3 score cp 15 pv c2c4 e7e5',
								'bestmove e2e4 ponder e7e5',
							].join('\n'),
						} as MessageEvent);
					}, 0);
				}
			}
			terminate() {}
		}

		const engine = new StockfishWorkerEngine('/mock.js', () => new MockAnalyzeWorker());
		const analysis = await engine.analyzePosition(
			'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
			{ multiPv: 3, depth: 12, movetimeMs: 250 },
		);

		expect(receivedCommands).toContain('setoption name Skill Level value 20');
		expect(receivedCommands).toContain('setoption name UCI_LimitStrength value false');
		expect(receivedCommands).toContain('setoption name MultiPV value 3');
		expect(analysis.bestMove).toBe('e2e4');
		expect(analysis.lines).toHaveLength(3);
		expect(analysis.lines[0].pvMoves).toEqual(['e2e4', 'e7e5', 'g1f3']);
		expect(analysis.lines[1].move).toBe('d2d4');
		expect(analysis.lines[2].scoreCp).toBe(15);

		engine.dispose();
	});
});

describe('clock formatting, eval bar, and opening detection', () => {
	it('formats clocks, move durations, and time controls cleanly', () => {
		expect(formatClockMs(null)).toBe('∞');
		expect(formatClockMs(600_000)).toBe('10:00');
		expect(formatClockMs(192_000)).toBe('03:12');
		expect(formatClockMs(0)).toBe('00:00');
		expect(formatMoveDurationMs(5_200)).toBe('0:05');
		expect(formatMoveDurationMs(74_000)).toBe('1:14');
		expect(getTimeControlById('5+3').incrementSeconds).toBe(3);
	});

	it('maps Stockfish centipawn and mate scores to bounded eval percentages', () => {
		expect(evalToWhitePercent(null, null)).toBe(50);
		expect(evalToWhitePercent(0, null)).toBe(50);
		expect(evalToWhitePercent(450, null)).toBeGreaterThan(75);
		expect(evalToWhitePercent(-450, null)).toBeLessThan(25);
		expect(evalToWhitePercent(null, 2)).toBe(95);
		expect(evalToWhitePercent(null, -2)).toBe(5);
	});

	it('detects classical openings and translates SAN to Spanish notation', () => {
		expect(detectOpeningName(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'])).toBe('Ruy López (Española)');
		expect(detectOpeningName(['e4', 'c5'])).toBe('Defensa Siciliana');
		expect(detectOpeningName([])).toBe('posición inicial');
		expect(toSpanishSan('Nf3')).toBe('Cf3');
		expect(toSpanishSan('Bb5+')).toBe('Ab5+');
		expect(toSpanishSan('e8=Q#')).toBe('e8=D#');
		expect(toSpanishSan('O-O')).toBe('O-O');
	});
});

describe('right-click board annotations (arrows and square marks)', () => {
	it('toggles arrows on and off and updates color when redrawn with a new color', () => {
		let arrows = toggleArrow([], 'e2', 'e4', 'amber');
		expect(arrows).toEqual([{ from: 'e2', to: 'e4', color: 'amber' }]);

		// Re-drawing with different color updates color
		arrows = toggleArrow(arrows, 'e2', 'e4', 'green');
		expect(arrows).toEqual([{ from: 'e2', to: 'e4', color: 'green' }]);

		// Re-drawing with same color removes it
		arrows = toggleArrow(arrows, 'e2', 'e4', 'green');
		expect(arrows).toEqual([]);
	});

	it('toggles square marks cleanly', () => {
		let marks = toggleSquareMark([], 'f7', 'aka');
		expect(marks).toEqual([{ square: 'f7', color: 'aka' }]);
		marks = toggleSquareMark(marks, 'f7', 'aka');
		expect(marks).toEqual([]);
	});

	it('maps square centers and arrow geometry for both board orientations', () => {
		expect(squareToCenter('a8', false)).toEqual({ x: 50, y: 50 });
		expect(squareToCenter('a8', true)).toEqual({ x: 750, y: 750 });
		expect(computeArrowGeometry('e2', 'e2', false)).toBeNull();
		const geom = computeArrowGeometry('e2', 'e4', false);
		expect(geom).not.toBeNull();
		expect(geom!.x1).toBe(450);
		expect(geom!.y1).toBeGreaterThan(geom!.y2);
	});
});

