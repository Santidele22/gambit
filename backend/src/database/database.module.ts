import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { DataSourceOptions } from 'typeorm';
import { GameEntity } from './entities/game.entity';
import { RepertoireLineEntity } from './entities/repertoire-line.entity';
import { ScarEntity } from './entities/scar.entity';
import { StudyProgressEntity } from './entities/study-progress.entity';
import { UserEntity } from './entities/user.entity';

export const GAMBIT_ENTITIES = [
	UserEntity,
	GameEntity,
	ScarEntity,
	StudyProgressEntity,
	RepertoireLineEntity,
];

export function buildDataSourceOptions(databaseUrl = process.env.DATABASE_URL): DataSourceOptions {
	if (databaseUrl && databaseUrl.trim().length > 0) {
		return {
			type: 'postgres',
			url: databaseUrl,
			ssl: databaseUrl.includes('localhost') ? false : { rejectUnauthorized: false },
			entities: GAMBIT_ENTITIES,
			synchronize: process.env.DB_SYNC === 'true',
		};
	}

	return {
		type: 'sqljs',
		autoSave: false,
		entities: GAMBIT_ENTITIES,
		synchronize: true,
	};
}

@Module({
	imports: [
		TypeOrmModule.forRootAsync({
			useFactory: () => buildDataSourceOptions(),
		}),
		TypeOrmModule.forFeature(GAMBIT_ENTITIES),
	],
	exports: [TypeOrmModule],
})
export class DatabaseModule {}
