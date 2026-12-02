import type { ChessRival } from './rivals';

export interface CandidateMove {
	multipv: number;
	depth: number;
	scoreCp: number;
	mateIn: number | null;
	move: string;
}

export interface EngineMoveResult {
	move: string;
	scoreCp: number | null;
	mateIn: number | null;
}

const BESTMOVE_RE = /^bestmove\s+([a-h][1-8][a-h][1-8][qrbn]?)/;
const INFO_DEPTH_RE = /\bdepth\s+(\d+)/;
const INFO_MULTIPV_RE = /\bmultipv\s+(\d+)/;
const INFO_SCORE_CP_RE = /\bscore\s+cp\s+(-?\d+)/;
const INFO_SCORE_MATE_RE = /\bscore\s+mate\s+(-?\d+)/;
const INFO_PV_RE = /\bpv\s+([a-h][1-8][a-h][1-8][qrbn]?)/;

export function parseBestMove(line: string): string | null {
	const match = BESTMOVE_RE.exec(line.trim());
	return match ? match[1] : null;
}

export function parseInfoLine(line: string): CandidateMove | null {
	if (!line.startsWith('info ')) return null;
	const pvMatch = INFO_PV_RE.exec(line);
	if (!pvMatch) return null;

	const depthMatch = INFO_DEPTH_RE.exec(line);
	const multipvMatch = INFO_MULTIPV_RE.exec(line);
	const cpMatch = INFO_SCORE_CP_RE.exec(line);
	const mateMatch = INFO_SCORE_MATE_RE.exec(line);

	if (!cpMatch && !mateMatch) return null;

	const mateIn = mateMatch ? Number(mateMatch[1]) : null;
	const scoreCp = mateIn !== null
		? (mateIn >= 0 ? 10000 : -10000)
		: Number(cpMatch![1]);

	return {
		multipv: multipvMatch ? Number(multipvMatch[1]) : 1,
		depth: depthMatch ? Number(depthMatch[1]) : 1,
		scoreCp,
		mateIn,
		move: pvMatch[1],
	};
}

export function buildRivalSetupCommands(rival: ChessRival): string[] {
	const { uciElo, skillLevel, multiPv } = rival.engine;
	const commands: string[] = [
		`setoption name MultiPV value ${multiPv}`,
		`setoption name Skill Level value ${skillLevel}`,
	];

	if (uciElo !== null && uciElo >= 1320) {
		commands.push('setoption name UCI_LimitStrength value true');
		commands.push(`setoption name UCI_Elo value ${uciElo}`);
	} else {
		commands.push('setoption name UCI_LimitStrength value false');
	}

	return commands;
}

export function selectMoveForRival(
	rival: ChessRival,
	candidates: CandidateMove[],
	fallbackBestMove: string,
	rng: () => number = Math.random,
): EngineMoveResult {
	const sorted = [...candidates].sort((a, b) => a.multipv - b.multipv);
	const primary = sorted[0];

	if (sorted.length <= 1 || rival.engine.blunderChance <= 0) {
		return {
			move: primary?.move ?? fallbackBestMove,
			scoreCp: primary?.scoreCp ?? null,
			mateIn: primary?.mateIn ?? null,
		};
	}

	const roll = rng();
	if (roll >= rival.engine.blunderChance) {
		return {
			move: primary.move,
			scoreCp: primary.scoreCp,
			mateIn: primary.mateIn,
		};
	}

	// Pick among suboptimal candidates, avoiding outright mate-in-1 blunders when possible.
	const alternatives = sorted.slice(1);
	const safeAlternatives = alternatives.filter((c) => c.mateIn === null || c.mateIn > 0);
	const pool = safeAlternatives.length > 0 ? safeAlternatives : alternatives;
	const index = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
	const chosen = pool[index];

	return {
		move: chosen.move,
		scoreCp: primary.scoreCp,
		mateIn: primary.mateIn,
	};
}

export interface WorkerLike {
	onmessage: ((event: MessageEvent) => void) | null;
	onerror: ((event: ErrorEvent) => void) | null;
	postMessage(message: string): void;
	terminate(): void;
}

export class StockfishWorkerEngine {
	private worker: WorkerLike | null = null;
	private readyPromise: Promise<void> | null = null;
	private listeners = new Set<(line: string) => void>();
	private currentRivalId: string | null = null;
	private disposed = false;
	private activeSearchDrain: Promise<void> | null = null;
	private resolveActiveSearchDrain: (() => void) | null = null;
	private queue: Promise<void> = Promise.resolve();

	constructor(
		private readonly workerUrl = '/stockfish/stockfish-19-lite-single.js',
		private readonly createWorker: (url: string) => WorkerLike = (url) => new Worker(url),
	) {}

	private enqueue<T>(task: () => Promise<T>): Promise<T> {
		const run = this.queue.then(task, task);
		this.queue = run.then(
			() => undefined,
			() => undefined,
		);
		return run;
	}

	private resetWorkerOnError(): void {
		this.listeners.clear();
		this.worker?.terminate();
		this.worker = null;
		this.readyPromise = null;
		this.currentRivalId = null;
		this.finishActiveSearchDrain();
	}

	private finishActiveSearchDrain(): void {
		if (this.resolveActiveSearchDrain) {
			const resolve = this.resolveActiveSearchDrain;
			this.resolveActiveSearchDrain = null;
			this.activeSearchDrain = null;
			resolve();
		}
	}

	private ensureWorker(): Promise<void> {
		if (this.disposed) {
			return Promise.reject(new Error('Stockfish engine was disposed'));
		}
		if (this.readyPromise) return this.readyPromise;

		this.readyPromise = new Promise<void>((resolve, reject) => {
			try {
				const worker = this.createWorker(this.workerUrl);
				this.worker = worker;

				const fail = (err: Error) => {
					clearTimeout(timeout);
					this.listeners.delete(onLine);
					this.resetWorkerOnError();
					reject(err);
				};

				const timeout = setTimeout(() => {
					fail(new Error('Stockfish initialization timed out'));
				}, 15000);

				worker.onmessage = (event: MessageEvent) => {
					const text = typeof event.data === 'string' ? event.data : String(event.data ?? '');
					for (const rawLine of text.split(/\r?\n/)) {
						const line = rawLine.trim();
						if (!line) continue;
						for (const listener of [...this.listeners]) {
							listener(line);
						}
					}
				};

				worker.onerror = (err) => {
					const message =
						typeof ErrorEvent !== 'undefined' && err instanceof ErrorEvent && err.message
							? err.message
							: 'Worker error';
					fail(new Error(message));
				};

				const onLine = (line: string) => {
					if (line === 'uciok') {
						worker.postMessage('isready');
					} else if (line === 'readyok') {
						this.listeners.delete(onLine);
						clearTimeout(timeout);
						resolve();
					}
				};

				this.listeners.add(onLine);
				worker.postMessage('uci');
			} catch (err) {
				this.resetWorkerOnError();
				reject(err instanceof Error ? err : new Error(String(err)));
			}
		});

		return this.readyPromise;
	}

	private waitForReady(): Promise<void> {
		return new Promise((resolve, reject) => {
			if (!this.worker) {
				reject(new Error('Worker not initialized'));
				return;
			}
			const timeout = setTimeout(() => {
				this.listeners.delete(onLine);
				reject(new Error('Engine ready timeout'));
			}, 8000);

			const onLine = (line: string) => {
				if (line === 'readyok') {
					this.listeners.delete(onLine);
					clearTimeout(timeout);
					resolve();
				}
			};
			this.listeners.add(onLine);
			this.worker.postMessage('isready');
		});
	}

	private async drainActiveSearch(): Promise<void> {
		if (!this.activeSearchDrain) return;
		this.worker?.postMessage('stop');
		await Promise.race([
			this.activeSearchDrain,
			new Promise<void>((resolve) => setTimeout(resolve, 2500)),
		]);
		this.finishActiveSearchDrain();
	}

	private async applyRivalConfig(rival: ChessRival): Promise<void> {
		await this.ensureWorker();
		if (!this.worker || this.currentRivalId === rival.id) return;

		for (const cmd of buildRivalSetupCommands(rival)) {
			this.worker.postMessage(cmd);
		}
		await this.waitForReady();
		this.currentRivalId = rival.id;
	}

	async configureRival(rival: ChessRival): Promise<void> {
		return this.enqueue(async () => {
			await this.drainActiveSearch();
			await this.applyRivalConfig(rival);
		});
	}

	async newGame(rival: ChessRival): Promise<void> {
		return this.enqueue(async () => {
			await this.ensureWorker();
			await this.drainActiveSearch();
			if (!this.worker) return;
			this.worker.postMessage('ucinewgame');
			this.currentRivalId = null;
			await this.applyRivalConfig(rival);
		});
	}

	stop(): void {
		if (this.activeSearchDrain) {
			this.worker?.postMessage('stop');
		}
	}

	async computeMove(fen: string, rival: ChessRival): Promise<EngineMoveResult> {
		return this.enqueue(async () => {
			await this.drainActiveSearch();
			await this.applyRivalConfig(rival);
			if (!this.worker) {
				throw new Error('Stockfish worker is unavailable');
			}

			const candidatesByPv = new Map<number, CandidateMove>();
			this.activeSearchDrain = new Promise<void>((resolve) => {
				this.resolveActiveSearchDrain = resolve;
			});

			const rawBest = await new Promise<string>((resolve, reject) => {
				const timeout = setTimeout(() => {
					this.listeners.delete(onLine);
					this.worker?.postMessage('stop');
					reject(new Error('Stockfish search timed out'));
				}, Math.max(6000, rival.engine.movetimeMs * 8));

				const onLine = (line: string) => {
					const info = parseInfoLine(line);
					if (info) {
						const existing = candidatesByPv.get(info.multipv);
						if (!existing || info.depth >= existing.depth) {
							candidatesByPv.set(info.multipv, info);
						}
						return;
					}
					const best = parseBestMove(line);
					if (best) {
						this.listeners.delete(onLine);
						clearTimeout(timeout);
						this.finishActiveSearchDrain();
						resolve(best);
					}
				};

				this.listeners.add(onLine);
				this.worker!.postMessage(`position fen ${fen}`);
				this.worker!.postMessage(
					`go depth ${rival.engine.depth} movetime ${rival.engine.movetimeMs}`,
				);
			});

			return selectMoveForRival(rival, [...candidatesByPv.values()], rawBest);
		});
	}

	dispose(): void {
		this.disposed = true;
		this.finishActiveSearchDrain();
		this.listeners.clear();
		this.worker?.terminate();
		this.worker = null;
		this.readyPromise = null;
	}
}
