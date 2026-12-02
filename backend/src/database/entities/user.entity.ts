import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('users')
export class UserEntity {
	@PrimaryColumn({ type: 'varchar', length: 128 })
	id!: string;

	@Column({ type: 'varchar', length: 255, unique: true })
	email!: string;

	@Column({ type: 'varchar', length: 120, default: 'Jugador' })
	displayName!: string;

	@Column({ type: 'varchar', length: 80, nullable: true })
	chessComUsername!: string | null;

	@CreateDateColumn()
	createdAt!: Date;
}
