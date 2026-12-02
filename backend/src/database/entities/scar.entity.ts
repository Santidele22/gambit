import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('scars')
export class ScarEntity {
	@PrimaryGeneratedColumn('uuid')
	id!: string;

	@Index()
	@Column({ type: 'varchar', length: 128 })
	ownerId!: string;

	@Column({ type: 'varchar', length: 128, nullable: true })
	gameId!: string | null;

	@Column({ type: 'text' })
	fen!: string;

	@Column({ type: 'varchar', length: 12 })
	bestMoveUci!: string;

	@Column({ type: 'varchar', length: 12 })
	playedMoveUci!: string;

	@Column({ type: 'integer', default: 0 })
	evalDropCp!: number;

	@Column({ type: 'integer', nullable: true })
	clockRemainingSec!: number | null;

	@Column({ type: 'text', default: '' })
	userNote!: string;

	@Column({ type: 'float', default: 2.5 })
	easeFactor!: number;

	@Column({ type: 'integer', default: 1 })
	intervalDays!: number;

	@Column({ type: 'integer', default: 0 })
	reps!: number;

	@Index()
	@Column({ type: 'varchar', length: 40 })
	nextReviewAt!: string;

	@CreateDateColumn()
	createdAt!: Date;
}
