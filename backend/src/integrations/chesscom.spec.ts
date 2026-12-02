import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildDataSourceOptions } from '../database/database.module';
import { GameEntity } from '../database/entities/game.entity';
import { ChessComService } from './chesscom.service';

describe('ChessComService', () => {
	let ds: DataSource;
	let service: ChessComService;

	beforeAll(async () => {
		ds = new DataSource(buildDataSourceOptions(''));
		await ds.initialize();
		service = new ChessComService(ds.getRepository(GameEntity));
	});

	afterAll(async () => {
		if (ds?.isInitialized) await ds.destroy();
	});

	it('imports games idempotently without duplicating on second sync', async () => {
		const mockFetch = (async () =>
			new Response(
				JSON.stringify({
					games: [
						{
							url: 'https://www.chess.com/game/live/999',
							pgn: '1. e4 {[%clk 0:09:58]} e5 {[%clk 0:09:55]} 2. Nf3 Nc6',
							time_control: '600',
							end_time: 1733140000,
							white: { username: 'santidele', rating: 950, result: 'win' },
							black: { username: 'club_rival', rating: 970, result: 'resigned' },
						},
					],
				}),
				{ status: 200 },
			)) as unknown as typeof fetch;

		const first = await service.syncMonthlyGames('user-1', 'santidele', 2026, 12, mockFetch);
		expect(first.imported).toBe(1);
		expect(first.skipped).toBe(0);

		const second = await service.syncMonthlyGames('user-1', 'santidele', 2026, 12, mockFetch);
		expect(second.imported).toBe(0);
		expect(second.skipped).toBe(1);
	});

	it('rejects invalid usernames cleanly', async () => {
		await expect(service.syncMonthlyGames('user-1', 'bad user!')).rejects.toThrow(
			'Invalid Chess.com username',
		);
	});
});
