import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { GameEntity } from '../database/entities/game.entity';

interface ChessComPlayer {
	username?: string;
	rating?: number;
	result?: string;
}

interface ChessComGame {
	url?: string;
	pgn?: string;
	time_control?: string;
	end_time?: number;
	white?: ChessComPlayer;
	black?: ChessComPlayer;
}

export interface SyncChessComResult {
	username: string;
	year: number;
	month: number;
	fetched: number;
	imported: number;
	skipped: number;
}

function mapResult(whiteResult?: string, blackResult?: string): string {
	if (whiteResult === 'win') return '1-0';
	if (blackResult === 'win') return '0-1';
	return '1/2-1/2';
}

@Injectable()
export class ChessComService {
	constructor(
		@InjectRepository(GameEntity)
		private readonly games: Repository<GameEntity>,
	) {}

	async syncMonthlyGames(
		ownerId: string,
		username: string,
		year?: number,
		month?: number,
		fetcher: typeof fetch = fetch,
	): Promise<SyncChessComResult> {
		const cleanUser = username.trim().toLowerCase();
		if (!/^[a-z0-9_-]{2,40}$/i.test(cleanUser)) {
			throw new BadRequestException('Invalid Chess.com username');
		}

		const now = new Date();
		const targetYear = year ?? now.getUTCFullYear();
		const targetMonth = month ?? now.getUTCMonth() + 1;
		const mm = String(targetMonth).padStart(2, '0');
		const url = `https://api.chess.com/pub/player/${encodeURIComponent(cleanUser)}/games/${targetYear}/${mm}`;

		const res = await fetcher(url, {
			headers: {
				'User-Agent': 'GambitChessDojo/1.0 (https://github.com/Santidele22/gambit)',
				Accept: 'application/json',
			},
		});

		if (!res.ok) {
			throw new BadRequestException(`Chess.com API returned HTTP ${res.status}`);
		}

		const payload = (await res.json()) as { games?: ChessComGame[] };
		const items = Array.isArray(payload.games) ? payload.games : [];

		let imported = 0;
		let skipped = 0;

		for (const item of items) {
			if (!item.url || !item.pgn) {
				skipped += 1;
				continue;
			}
			const existing = await this.games.findOneBy({ ownerId, externalId: item.url });
			if (existing) {
				skipped += 1;
				continue;
			}

			const isWhite = item.white?.username?.toLowerCase() === cleanUser;
			const opponent = isWhite ? item.black : item.white;

			await this.games.save(
				this.games.create({
					ownerId,
					source: 'chesscom',
					externalId: item.url,
					pgn: item.pgn,
					result: mapResult(item.white?.result, item.black?.result),
					playerColor: isWhite ? 'w' : 'b',
					timeControl: item.time_control ?? 'unknown',
					opponentName: opponent?.username ?? 'Chess.com opponent',
					opponentElo: typeof opponent?.rating === 'number' ? opponent.rating : null,
					playedAt: item.end_time
						? new Date(item.end_time * 1000).toISOString()
						: new Date().toISOString(),
				}),
			);
			imported += 1;
		}

		return {
			username: cleanUser,
			year: targetYear,
			month: targetMonth,
			fetched: items.length,
			imported,
			skipped,
		};
	}
}
