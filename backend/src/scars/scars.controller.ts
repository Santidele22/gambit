import {
	Body,
	Controller,
	Get,
	NotFoundException,
	Param,
	Patch,
	Post,
	UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, type Repository } from 'typeorm';
import { OwnerGuard, OwnerId } from '../auth/owner.guard';
import { ScarEntity } from '../database/entities/scar.entity';
import { computeNextSm2Review } from '../database/sm2';

export interface CreateScarDto {
	gameId?: string | null;
	fen: string;
	bestMoveUci: string;
	playedMoveUci: string;
	evalDropCp?: number;
	clockRemainingSec?: number | null;
	userNote?: string;
}

export interface ReviewScarDto {
	quality: number;
	userNote?: string;
}

@Controller('scars')
@UseGuards(OwnerGuard)
export class ScarsController {
	constructor(
		@InjectRepository(ScarEntity)
		private readonly scars: Repository<ScarEntity>,
	) {}

	@Get()
	listAll(@OwnerId() ownerId: string) {
		return this.scars.find({
			where: { ownerId },
			order: { createdAt: 'DESC' },
			take: 100,
		});
	}

	@Get('due')
	listDue(@OwnerId() ownerId: string) {
		const nowIso = new Date().toISOString();
		return this.scars.find({
			where: {
				ownerId,
				nextReviewAt: LessThanOrEqual(nowIso),
			},
			order: { nextReviewAt: 'ASC' },
			take: 25,
		});
	}

	@Post()
	create(@OwnerId() ownerId: string, @Body() body: CreateScarDto) {
		const entity = this.scars.create({
			ownerId,
			gameId: body.gameId ?? null,
			fen: body.fen,
			bestMoveUci: body.bestMoveUci,
			playedMoveUci: body.playedMoveUci,
			evalDropCp: body.evalDropCp ?? 0,
			clockRemainingSec: body.clockRemainingSec ?? null,
			userNote: body.userNote ?? '',
			nextReviewAt: new Date().toISOString(),
		});
		return this.scars.save(entity);
	}

	@Patch(':id/review')
	async review(
		@OwnerId() ownerId: string,
		@Param('id') id: string,
		@Body() body: ReviewScarDto,
	) {
		const scar = await this.scars.findOneBy({ id, ownerId });
		if (!scar) throw new NotFoundException('Scar not found');

		const next = computeNextSm2Review(
			{
				easeFactor: scar.easeFactor,
				intervalDays: scar.intervalDays,
				reps: scar.reps,
			},
			body.quality,
		);

		scar.easeFactor = next.easeFactor;
		scar.intervalDays = next.intervalDays;
		scar.reps = next.reps;
		scar.nextReviewAt = next.nextReviewAt;
		if (typeof body.userNote === 'string') {
			scar.userNote = body.userNote;
		}
		return this.scars.save(scar);
	}
}
