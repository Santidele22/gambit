import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildDataSourceOptions } from './database.module';
import { GameEntity } from './entities/game.entity';
import { ScarEntity } from './entities/scar.entity';
import { StudyProgressEntity } from './entities/study-progress.entity';
import { computeNextSm2Review } from './sm2';

describe('Gambit TypeORM schema & SM-2', () => {
	let ds: DataSource;

	beforeAll(async () => {
		ds = new DataSource(buildDataSourceOptions(''));
		await ds.initialize();
	});

	afterAll(async () => {
		if (ds?.isInitialized) {
			await ds.destroy();
		}
	});

	it('persists games, scars, and study progress isolated by ownerId', async () => {
		const gameRepo = ds.getRepository(GameEntity);
		const scarRepo = ds.getRepository(ScarEntity);
		const progressRepo = ds.getRepository(StudyProgressEntity);

		const savedGame = await gameRepo.save(
			gameRepo.create({
				ownerId: 'user-a',
				source: 'chesscom',
				externalId: 'https://www.chess.com/game/live/123',
				pgn: '1. e4 e5 2. Nf3 Nc6',
				result: '1-0',
				playerColor: 'w',
				timeControl: '10+0',
				opponentName: 'rival_club',
				opponentElo: 980,
				playedAt: '2026-12-02T12:00:00.000Z',
			}),
		);

		const savedScar = await scarRepo.save(
			scarRepo.create({
				ownerId: 'user-a',
				gameId: savedGame.id,
				fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
				bestMoveUci: 'f1b5',
				playedMoveUci: 'f1c4',
				evalDropCp: 240,
				clockRemainingSec: 420,
				userNote: 'No vi el salto del caballo',
				nextReviewAt: '2026-12-03T12:00:00.000Z',
			}),
		);

		await progressRepo.save(
			progressRepo.create({
				ownerId: 'user-a',
				moduleId: 'endgames',
				completedCount: 3,
				attemptsCount: 5,
				streakDays: 2,
				dataJson: '{"solved":["k-q-mate"]}',
			}),
		);

		expect(await gameRepo.count({ where: { ownerId: 'user-a' } })).toBe(1);
		expect(await gameRepo.count({ where: { ownerId: 'user-b' } })).toBe(0);
		expect(savedScar.easeFactor).toBe(2.5);
		expect(await progressRepo.findOneBy({ ownerId: 'user-a', moduleId: 'endgames' })).not.toBeNull();
	});

	it('computes SM-2 intervals for recall vs lapse', () => {
		const now = new Date('2026-12-02T12:00:00.000Z');
		const first = computeNextSm2Review({ easeFactor: 2.5, intervalDays: 1, reps: 0 }, 4, now);
		expect(first.reps).toBe(1);
		expect(first.intervalDays).toBe(1);

		const second = computeNextSm2Review(first, 5, now);
		expect(second.reps).toBe(2);
		expect(second.intervalDays).toBe(3);

		const lapse = computeNextSm2Review(second, 1, now);
		expect(lapse.reps).toBe(0);
		expect(lapse.intervalDays).toBe(1);
	});
});
