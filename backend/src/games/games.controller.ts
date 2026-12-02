import {
	Body,
	Controller,
	Delete,
	Get,
	NotFoundException,
	Param,
	Post,
	UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { OwnerGuard, OwnerId } from '../auth/owner.guard';
import { GameEntity, type GameSource } from '../database/entities/game.entity';

export interface CreateGameDto {
	source?: GameSource;
	externalId?: string | null;
	pgn: string;
	result?: string;
	playerColor?: 'w' | 'b';
	timeControl?: string;
	opponentName?: string;
	opponentElo?: number | null;
	playedAt?: string;
}

@Controller('games')
@UseGuards(OwnerGuard)
export class GamesController {
	constructor(
		@InjectRepository(GameEntity)
		private readonly games: Repository<GameEntity>,
	) {}

	@Get()
	list(@OwnerId() ownerId: string) {
		return this.games.find({
			where: { ownerId },
			order: { playedAt: 'DESC' },
			take: 50,
		});
	}

	@Get(':id')
	async getOne(@OwnerId() ownerId: string, @Param('id') id: string) {
		const game = await this.games.findOneBy({ id, ownerId });
		if (!game) throw new NotFoundException('Game not found');
		return game;
	}

	@Post()
	create(@OwnerId() ownerId: string, @Body() body: CreateGameDto) {
		const entity = this.games.create({
			ownerId,
			source: body.source ?? 'gambit',
			externalId: body.externalId ?? null,
			pgn: body.pgn,
			result: body.result ?? '*',
			playerColor: body.playerColor ?? 'w',
			timeControl: body.timeControl ?? '10+0',
			opponentName: body.opponentName ?? 'Santi',
			opponentElo: body.opponentElo ?? null,
			playedAt: body.playedAt ?? new Date().toISOString(),
		});
		return this.games.save(entity);
	}

	@Delete(':id')
	async remove(@OwnerId() ownerId: string, @Param('id') id: string) {
		const result = await this.games.delete({ id, ownerId });
		if (!result.affected) throw new NotFoundException('Game not found');
		return { deleted: true };
	}
}
