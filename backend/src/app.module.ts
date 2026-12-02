import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { GamesController } from './games/games.controller';
import { HealthController } from './health/health.controller';
import { ChessComController } from './integrations/chesscom.controller';
import { ChessComService } from './integrations/chesscom.service';
import { ScarsController } from './scars/scars.controller';
import { StudyController } from './study/study.controller';

@Module({
	imports: [DatabaseModule],
	controllers: [
		HealthController,
		GamesController,
		ScarsController,
		StudyController,
		ChessComController,
	],
	providers: [ChessComService],
})
export class AppModule {}
