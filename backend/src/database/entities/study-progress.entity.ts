import { Column, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('study_progress')
@Index(['ownerId', 'moduleId'], { unique: true })
export class StudyProgressEntity {
	@PrimaryGeneratedColumn('uuid')
	id!: string;

	@Index()
	@Column({ type: 'varchar', length: 128 })
	ownerId!: string;

	@Column({ type: 'varchar', length: 64 })
	moduleId!: string;

	@Column({ type: 'integer', default: 0 })
	completedCount!: number;

	@Column({ type: 'integer', default: 0 })
	attemptsCount!: number;

	@Column({ type: 'integer', default: 0 })
	streakDays!: number;

	@Column({ type: 'text', default: '{}' })
	dataJson!: string;

	@UpdateDateColumn()
	updatedAt!: Date;
}
