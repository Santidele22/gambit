import {
	Body,
	Controller,
	Delete,
	Get,
	NotFoundException,
	Param,
	Post,
	Put,
	UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { OwnerGuard, OwnerId } from '../auth/owner.guard';
import { GameEntity } from '../database/entities/game.entity';
import { RepertoireLineEntity } from '../database/entities/repertoire-line.entity';
import { ScarEntity } from '../database/entities/scar.entity';
import { StudyProgressEntity } from '../database/entities/study-progress.entity';

export interface UpsertProgressDto {
	completedCount: number;
	attemptsCount: number;
	streakDays?: number;
	dataJson?: string;
}

export interface CreateRepertoireDto {
	name: string;
	color?: 'w' | 'b';
	movesSan: string;
	planNote?: string;
}

@Controller()
@UseGuards(OwnerGuard)
export class StudyController {
	constructor(
		@InjectRepository(StudyProgressEntity)
		private readonly progressRepo: Repository<StudyProgressEntity>,
		@InjectRepository(RepertoireLineEntity)
		private readonly repertoireRepo: Repository<RepertoireLineEntity>,
		@InjectRepository(GameEntity)
		private readonly gamesRepo: Repository<GameEntity>,
		@InjectRepository(ScarEntity)
		private readonly scarsRepo: Repository<ScarEntity>,
	) {}

	@Get('study/progress')
	listProgress(@OwnerId() ownerId: string) {
		return this.progressRepo.find({ where: { ownerId } });
	}

	@Put('study/progress/:moduleId')
	async upsertProgress(
		@OwnerId() ownerId: string,
		@Param('moduleId') moduleId: string,
		@Body() body: UpsertProgressDto,
	) {
		let row = await this.progressRepo.findOneBy({ ownerId, moduleId });
		if (!row) {
			row = this.progressRepo.create({ ownerId, moduleId });
		}
		row.completedCount = body.completedCount;
		row.attemptsCount = body.attemptsCount;
		if (typeof body.streakDays === 'number') row.streakDays = body.streakDays;
		if (typeof body.dataJson === 'string') row.dataJson = body.dataJson;
		return this.progressRepo.save(row);
	}

	@Get('repertoire')
	listRepertoire(@OwnerId() ownerId: string) {
		return this.repertoireRepo.find({
			where: { ownerId },
			order: { createdAt: 'DESC' },
		});
	}

	@Post('repertoire')
	createRepertoire(@OwnerId() ownerId: string, @Body() body: CreateRepertoireDto) {
		const row = this.repertoireRepo.create({
			ownerId,
			name: body.name,
			color: body.color ?? 'w',
			movesSan: body.movesSan,
			planNote: body.planNote ?? '',
		});
		return this.repertoireRepo.save(row);
	}

	@Delete('repertoire/:id')
	async deleteRepertoire(@OwnerId() ownerId: string, @Param('id') id: string) {
		const res = await this.repertoireRepo.delete({ id, ownerId });
		if (!res.affected) throw new NotFoundException('Repertoire line not found');
		return { deleted: true };
	}

	@Get('stats/summary')
	async summary(@OwnerId() ownerId: string) {
		const [gamesCount, scarsCount, progress] = await Promise.all([
			this.gamesRepo.count({ where: { ownerId } }),
			this.scarsRepo.count({ where: { ownerId } }),
			this.progressRepo.find({ where: { ownerId } }),
		]);
		const completedExercises = progress.reduce((sum, p) => sum + p.completedCount, 0);
		return {
			gamesCount,
			scarsCount,
			completedExercises,
			modulesTracked: progress.length,
		};
	}
}
