import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { OwnerGuard, OwnerId } from '../auth/owner.guard';
import { ChessComService } from './chesscom.service';

export interface SyncChessComDto {
	username: string;
	year?: number;
	month?: number;
}

@Controller('integrations/chesscom')
@UseGuards(OwnerGuard)
export class ChessComController {
	constructor(private readonly chessCom: ChessComService) {}

	@Post('sync')
	sync(@OwnerId() ownerId: string, @Body() body: SyncChessComDto) {
		return this.chessCom.syncMonthlyGames(ownerId, body.username, body.year, body.month);
	}
}
