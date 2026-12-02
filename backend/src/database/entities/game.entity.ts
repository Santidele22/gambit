import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type GameSource = 'gambit' | 'chesscom';

@Entity('games')
@Index(['ownerId', 'externalId'], { unique: true })
export class GameEntity {
	@PrimaryGeneratedColumn('uuid')
	id!: string;

	@Index()
	@Column({ type: 'varchar', length: 128 })
	ownerId!: string;

	@Column({ type: 'varchar', length: 32, default: 'gambit' })
	source!: GameSource;

	@Column({ type: 'varchar', length: 255, nullable: true })
	externalId!: string | null;

	@Column({ type: 'text' })
	pgn!: string;

	@Column({ type: 'varchar', length: 16, default: '*' })
	result!: string;

	@Column({ type: 'varchar', length: 1, default: 'w' })
	playerColor!: 'w' | 'b';

	@Column({ type: 'varchar', length: 32, default: '10+0' })
	timeControl!: string;

	@Column({ type: 'varchar', length: 120, default: 'Santi' })
	opponentName!: string;

	@Column({ type: 'integer', nullable: true })
	opponentElo!: number | null;

	@Column({ type: 'varchar', length: 40 })
	playedAt!: string;

	@CreateDateColumn()
	createdAt!: Date;
}
