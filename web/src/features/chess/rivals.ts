export type RivalId =
	| 'santi'
	| 'morphy'
	| 'capablanca'
	| 'tal'
	| 'karpov'
	| 'anand'
	| 'kasparov';

export interface RivalEngineConfig {
	/** Stockfish UCI_Elo (valid when >= 1320; null uses MultiPV human-slip selection). */
	uciElo: number | null;
	/** Stockfish Skill Level (0-20). */
	skillLevel: number;
	/** Search depth limit for predictable browser latency. */
	depth: number;
	/** Maximum search time in milliseconds. */
	movetimeMs: number;
	/** Number of candidate lines to evaluate (MultiPV). */
	multiPv: number;
	/** Probability [0..1] of picking a lower MultiPV line for human-like slips. */
	blunderChance: number;
	/** Artificial pause so the opponent feels unhurried, matching "código con calma". */
	thinkDelayMs: number;
}

export interface ChessRival {
	id: RivalId;
	name: string;
	shortName: string;
	elo: number;
	level: number;
	difficultyPips: 1 | 2 | 3 | 4 | 5;
	tierLabel: string;
	responseTempo: string;
	piece: 'p' | 'n' | 'r' | 'b' | 'k' | 'q';
	era: string;
	origin: string;
	epithet: string;
	style: string;
	bio: string;
	monogram: string;
	engine: RivalEngineConfig;
}

export const DEFAULT_RIVAL_ID: RivalId = 'santi';

export const RIVALS: readonly ChessRival[] = [
	{
		id: 'santi',
		name: 'Santi',
		shortName: 'Santi',
		elo: 950,
		level: 1,
		difficultyPips: 1,
		tierLabel: 'SUAVE',
		responseTempo: '~1–2 s',
		piece: 'p',
		era: 'Hoy',
		origin: 'Córdoba',
		epithet: 'El copista del taller',
		style: 'Calma, intuición y cicatrices a la vista',
		bio: 'Mi propio nivel real en el tablero. Juego despacio, pruebo ideas con curiosidad y si me cuelgo una pieza queda a la vista, como un remiendo kintsugi.',
		monogram: 'SD',
		engine: {
			uciElo: null,
			skillLevel: 0,
			depth: 3,
			movetimeMs: 220,
			multiPv: 5,
			blunderChance: 0.48,
			thinkDelayMs: 1250,
		},
	},
	{
		id: 'morphy',
		name: 'Paul Morphy',
		shortName: 'Morphy',
		elo: 1300,
		level: 2,
		difficultyPips: 2,
		tierLabel: 'CLÁSICO',
		responseTempo: '~1 s',
		piece: 'n',
		era: '1858',
		origin: 'Nueva Orleans',
		epithet: 'El romántico de café',
		style: 'Desarrollo ágil y sacrificios valientes',
		bio: 'Maestro del ajedrez clásico del siglo XIX. Prefiere abrir columnas, sacar cada pieza a trabajar y jugar con elegancia antes que acumular peones sin alma.',
		monogram: 'PM',
		engine: {
			uciElo: 1320,
			skillLevel: 4,
			depth: 6,
			movetimeMs: 320,
			multiPv: 3,
			blunderChance: 0.18,
			thinkDelayMs: 1350,
		},
	},
	{
		id: 'capablanca',
		name: 'José Raúl Capablanca',
		shortName: 'Capablanca',
		elo: 1650,
		level: 3,
		difficultyPips: 3,
		tierLabel: 'SÓLIDO',
		responseTempo: '~1 s',
		piece: 'r',
		era: '1921',
		origin: 'La Habana',
		epithet: 'La claridad',
		style: 'Simplicidad, orden y finales limpios',
		bio: 'Hacía que las posiciones más complejas parecieran evidentes. Busca líneas limpias, simplifica cuando conviene y demuestra que la calma pesa más que la prisa.',
		monogram: 'JC',
		engine: {
			uciElo: 1650,
			skillLevel: 9,
			depth: 8,
			movetimeMs: 420,
			multiPv: 2,
			blunderChance: 0.08,
			thinkDelayMs: 1500,
		},
	},
	{
		id: 'tal',
		name: 'Mikhail Tal',
		shortName: 'Tal',
		elo: 1950,
		level: 4,
		difficultyPips: 4,
		tierLabel: 'AGUDO',
		responseTempo: '~1 s',
		piece: 'b',
		era: '1960',
		origin: 'Riga',
		epithet: 'El mago de Riga',
		style: 'Caos artesanal, intuición y riesgo',
		bio: 'Llevaba a sus rivales a un bosque oscuro donde 2+2=5 y solo salía quien conservaba el criterio. Prefiere una iniciativa viva antes que una ventaja fría.',
		monogram: 'MT',
		engine: {
			uciElo: 1950,
			skillLevel: 13,
			depth: 10,
			movetimeMs: 520,
			multiPv: 2,
			blunderChance: 0.04,
			thinkDelayMs: 1450,
		},
	},
	{
		id: 'karpov',
		name: 'Anatoly Karpov',
		shortName: 'Karpov',
		elo: 2200,
		level: 5,
		difficultyPips: 4,
		tierLabel: 'POSICIONAL',
		responseTempo: '~1–2 s',
		piece: 'k',
		era: '1975',
		origin: 'Moscú',
		epithet: 'La boa posicional',
		style: 'Paciencia implacable y control profiláctico',
		bio: 'No necesita fuegos artificiales. Mejora su peor pieza, corta tus planes antes de que nazcan y convierte una pequeña grieta en una partida decidida.',
		monogram: 'AK',
		engine: {
			uciElo: 2200,
			skillLevel: 16,
			depth: 11,
			movetimeMs: 620,
			multiPv: 1,
			blunderChance: 0,
			thinkDelayMs: 1700,
		},
	},
	{
		id: 'anand',
		name: 'Viswanathan Anand',
		shortName: 'Anand',
		elo: 2400,
		level: 6,
		difficultyPips: 5,
		tierLabel: 'MAESTRO',
		responseTempo: '~1 s',
		piece: 'q',
		era: '2007',
		origin: 'Madrás',
		epithet: 'El Tigre de Madrás',
		style: 'Velocidad serena y precisión limpia',
		bio: 'Cinco veces campeón mundial y puente entre el ajedrez clásico y la era moderna. Combina cálculo afilado con una serenidad admirable frente al tablero.',
		monogram: 'VA',
		engine: {
			uciElo: 2400,
			skillLevel: 18,
			depth: 12,
			movetimeMs: 720,
			multiPv: 1,
			blunderChance: 0,
			thinkDelayMs: 1400,
		},
	},
	{
		id: 'kasparov',
		name: 'Garry Kasparov',
		shortName: 'Kasparov',
		elo: 2650,
		level: 7,
		difficultyPips: 5,
		tierLabel: 'LEYENDA',
		responseTempo: '~1–2 s',
		piece: 'k',
		era: '1985',
		origin: 'Bakú',
		epithet: 'Iniciativa total',
		style: 'Energía dinámica y presión constante',
		bio: 'Fuerza dinámica en estado puro y el humano que miró a las máquinas a los ojos. Castiga la pasividad y exige criterio propio en cada jugada.',
		monogram: 'GK',
		engine: {
			uciElo: 2650,
			skillLevel: 20,
			depth: 14,
			movetimeMs: 850,
			multiPv: 1,
			blunderChance: 0,
			thinkDelayMs: 1650,
		},
	},
];

export function getRivalById(id: string): ChessRival {
	return RIVALS.find((rival) => rival.id === id) ?? RIVALS[0];
}
