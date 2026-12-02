import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('repertoire_lines')
export class RepertoireLineEntity {
	@PrimaryGeneratedColumn('uuid')
	id!: string;

	@Index()
	@Column({ type: 'varchar', length: 128 })
	ownerId!: string;

	@Column({ type: 'varchar', length: 120 })
	name!: string;

	@Column({ type: 'varchar', length: 1, default: 'w' })
	color!: 'w' | 'b';

	@Column({ type: 'text' })
	movesSan!: string;

	@Column({ type: 'text', default: '' })
	planNote!: string;

	@CreateDateColumn()
	createdAt!: Date;
}
