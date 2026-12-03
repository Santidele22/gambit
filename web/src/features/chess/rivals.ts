export type RivalCategory = 'easy' | 'good' | 'im' | 'gm';

export const RIVAL_CATEGORIES: readonly {
	id: RivalCategory;
	label: string;
	eloRange: string;
}[] = [
	{ id: 'easy', label: 'Fáciles', eloRange: '600–1150' },
	{ id: 'good', label: 'Good Players', eloRange: '1300–1800' },
	{ id: 'im', label: 'IM', eloRange: '1950–2350' },
	{ id: 'gm', label: 'GM', eloRange: '2400–2750' },
];

export type RivalId =
	| 'mateo'
	| 'lucia'
	| 'santi'
	| 'ernesto'
	| 'morphy'
	| 'menchik'
	| 'philidor'
	| 'rubinstein'
	| 'tal'
	| 'nezhmetdinov'
	| 'karpov'
	| 'gotham'
	| 'faustino'
	| 'anand'
	| 'capablanca'
	| 'fischer'
	| 'kasparov'
	| 'carlsen';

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
	category: RivalCategory;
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
	// ── FÁCILES ────────────────────────────────────────────────────────────
	{
		id: 'mateo',
		category: 'easy',
		name: 'Mateo',
		shortName: 'Mateo',
		elo: 600,
		level: 1,
		difficultyPips: 1,
		tierLabel: 'FÁCIL',
		responseTempo: '~1 s',
		piece: 'p',
		era: 'Hoy',
		origin: 'Rosario',
		epithet: 'Principiante entusiasta',
		style: 'Saca la dama temprano y juega sin filtro',
		bio: 'Recién empieza a tomarle el gusto al tablero. Mueve rápido, busca jaques vistosos y suele dejar piezas sin defender cuando se entusiasma.',
		monogram: 'MA',
		engine: {
			uciElo: null,
			skillLevel: 0,
			depth: 2,
			movetimeMs: 140,
			multiPv: 6,
			blunderChance: 0.68,
			thinkDelayMs: 950,
		},
	},
	{
		id: 'lucia',
		category: 'easy',
		name: 'Lucía',
		shortName: 'Lucía',
		elo: 800,
		level: 2,
		difficultyPips: 1,
		tierLabel: 'FÁCIL',
		responseTempo: '~1 s',
		piece: 'p',
		era: 'Hoy',
		origin: 'Montevideo',
		epithet: 'De club barrial',
		style: 'Desarrollo prolijo con distracciones tácticas',
		bio: 'Conoce los mates básicos y recuerda sacar caballos y alfiles, pero todavía se le escapan horquillas y clavadas de dos jugadas.',
		monogram: 'LU',
		engine: {
			uciElo: null,
			skillLevel: 0,
			depth: 3,
			movetimeMs: 180,
			multiPv: 5,
			blunderChance: 0.56,
			thinkDelayMs: 1100,
		},
	},
	{
		id: 'santi',
		category: 'easy',
		name: 'Santi',
		shortName: 'Santi',
		elo: 950,
		level: 3,
		difficultyPips: 1,
		tierLabel: 'SUAVE',
		responseTempo: '~1–2 s',
		piece: 'p',
		era: 'Hoy',
		origin: 'Córdoba',
		epithet: 'El copista del taller',
		style: 'Calma, intuición y juego práctico',
		bio: 'Mi propio nivel real en el tablero. Juego despacio, pruebo ideas con curiosidad y si me cuelgo una pieza sigo peleando la posición.',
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
		id: 'ernesto',
		category: 'easy',
		name: 'Don Ernesto',
		shortName: 'Ernesto',
		elo: 1150,
		level: 4,
		difficultyPips: 2,
		tierLabel: 'FÁCIL',
		responseTempo: '~1–2 s',
		piece: 'n',
		era: 'Hoy',
		origin: 'Buenos Aires',
		epithet: 'Veterano de plaza',
		style: 'Apertura prudente, sufre bajo presión',
		bio: 'Lleva décadas jugando partidas de café. No regala piezas gratis en la apertura, pero cuando el centro se abre demasiado pierde el hilo.',
		monogram: 'DE',
		engine: {
			uciElo: null,
			skillLevel: 2,
			depth: 4,
			movetimeMs: 260,
			multiPv: 4,
			blunderChance: 0.32,
			thinkDelayMs: 1300,
		},
	},

	// ── GOOD PLAYERS ───────────────────────────────────────────────────────
	{
		id: 'morphy',
		category: 'good',
		name: 'Paul Morphy',
		shortName: 'Morphy',
		elo: 1300,
		level: 5,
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
		id: 'menchik',
		category: 'good',
		name: 'Vera Menchik',
		shortName: 'Menchik',
		elo: 1480,
		level: 6,
		difficultyPips: 2,
		tierLabel: 'CLUB',
		responseTempo: '~1 s',
		piece: 'b',
		era: '1927',
		origin: 'Londres',
		epithet: 'Clásica metódica',
		style: 'Estructura firme y castigo a la impaciencia',
		bio: 'Primera campeona mundial de la historia. Defiende con sangre fría y convierte los ataques prematuros del rival en finales ganados.',
		monogram: 'VM',
		engine: {
			uciElo: 1480,
			skillLevel: 6,
			depth: 7,
			movetimeMs: 360,
			multiPv: 3,
			blunderChance: 0.12,
			thinkDelayMs: 1400,
		},
	},
	{
		id: 'philidor',
		category: 'good',
		name: 'François-André Philidor',
		shortName: 'Philidor',
		elo: 1650,
		level: 7,
		difficultyPips: 3,
		tierLabel: 'ESTRATEGA',
		responseTempo: '~1 s',
		piece: 'p',
		era: '1749',
		origin: 'París',
		epithet: 'El alma del tablero',
		style: 'Cadenas de peones y avances pacientes',
		bio: 'Escribió que los peones son el alma del ajedrez. Prefiere ganar espacio paso a paso y sostener el centro antes que lanzar ataques aislados.',
		monogram: 'FP',
		engine: {
			uciElo: 1650,
			skillLevel: 9,
			depth: 8,
			movetimeMs: 420,
			multiPv: 2,
			blunderChance: 0.08,
			thinkDelayMs: 1450,
		},
	},
	{
		id: 'rubinstein',
		category: 'good',
		name: 'Akiba Rubinstein',
		shortName: 'Rubinstein',
		elo: 1800,
		level: 8,
		difficultyPips: 3,
		tierLabel: 'FINALES',
		responseTempo: '~1–2 s',
		piece: 'r',
		era: '1909',
		origin: 'Łódź',
		epithet: 'Arquitecto de finales',
		style: 'Armonía posicional y técnica de torres',
		bio: 'Su juego parece escrito con regla y compás. Centraliza las torres, cuida cada debilidad y brilla cuando quedan pocas piezas en el tablero.',
		monogram: 'AR',
		engine: {
			uciElo: 1800,
			skillLevel: 11,
			depth: 9,
			movetimeMs: 470,
			multiPv: 2,
			blunderChance: 0.06,
			thinkDelayMs: 1500,
		},
	},

	// ── IM ─────────────────────────────────────────────────────────────────
	{
		id: 'tal',
		category: 'im',
		name: 'Mikhail Tal',
		shortName: 'Tal',
		elo: 1950,
		level: 9,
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
		id: 'nezhmetdinov',
		category: 'im',
		name: 'Rashid Nezhmetdinov',
		shortName: 'Nezhmetdinov',
		elo: 2080,
		level: 10,
		difficultyPips: 4,
		tierLabel: 'IM · ATAQUE',
		responseTempo: '~1 s',
		piece: 'n',
		era: '1954',
		origin: 'Kazán',
		epithet: 'Fuego táctico',
		style: 'Sacrificios de dama y cacería al rey',
		bio: 'El Maestro Internacional más temido por los campeones soviéticos. Si le das un tiempo de más en el flanco de rey, no duda en entregar material.',
		monogram: 'RN',
		engine: {
			uciElo: 2080,
			skillLevel: 14,
			depth: 10,
			movetimeMs: 560,
			multiPv: 2,
			blunderChance: 0.02,
			thinkDelayMs: 1450,
		},
	},
	{
		id: 'karpov',
		category: 'im',
		name: 'Anatoly Karpov',
		shortName: 'Karpov',
		elo: 2200,
		level: 11,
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
		id: 'gotham',
		category: 'im',
		name: 'Levy Rozman',
		shortName: 'Gotham',
		elo: 2300,
		level: 12,
		difficultyPips: 4,
		tierLabel: 'IM · MODERNO',
		responseTempo: '~1 s',
		piece: 'q',
		era: 'Hoy',
		origin: 'Nueva York',
		epithet: 'El cronista moderno',
		style: 'Trampas prácticas y cálculo veloz',
		bio: 'Maestro Internacional contemporáneo. Combina aperturas venenosas, presión práctica con el reloj y sacrificios temáticos de torre.',
		monogram: 'LR',
		engine: {
			uciElo: 2300,
			skillLevel: 17,
			depth: 11,
			movetimeMs: 660,
			multiPv: 1,
			blunderChance: 0,
			thinkDelayMs: 1350,
		},
	},
	{
		id: 'faustino',
		category: 'im',
		name: 'Faustino Oro',
		shortName: 'Faustino',
		elo: 2350,
		level: 13,
		difficultyPips: 4,
		tierLabel: 'IM · PRODIGIO',
		responseTempo: '~1 s',
		piece: 'n',
		era: 'Hoy',
		origin: 'Buenos Aires',
		epithet: 'El pibe de San Cristóbal',
		style: 'Cálculo veloz, intuición táctica y descaro juvenil',
		bio: 'Maestro Internacional argentino y prodigio histórico del ajedrez. Juega con naturalidad asombrosa, calcula rápido en apuros y no le teme a ningún rival.',
		monogram: 'FO',
		engine: {
			uciElo: 2350,
			skillLevel: 18,
			depth: 12,
			movetimeMs: 680,
			multiPv: 1,
			blunderChance: 0,
			thinkDelayMs: 1300,
		},
	},

	// ── GM ─────────────────────────────────────────────────────────────────
	{
		id: 'anand',
		category: 'gm',
		name: 'Viswanathan Anand',
		shortName: 'Anand',
		elo: 2400,
		level: 14,
		difficultyPips: 5,
		tierLabel: 'GM · MAESTRO',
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
		id: 'capablanca',
		category: 'gm',
		name: 'José Raúl Capablanca',
		shortName: 'Capablanca',
		elo: 2480,
		level: 15,
		difficultyPips: 5,
		tierLabel: 'GM · CLARIDAD',
		responseTempo: '~1 s',
		piece: 'r',
		era: '1921',
		origin: 'La Habana',
		epithet: 'La máquina humana',
		style: 'Simplicidad cristalina y finales implacables',
		bio: 'Campeón mundial invicto durante años. Hacía que las posiciones más complejas parecieran evidentes y convertía ventajas mínimas en finales perfectos.',
		monogram: 'JC',
		engine: {
			uciElo: 2480,
			skillLevel: 19,
			depth: 13,
			movetimeMs: 760,
			multiPv: 1,
			blunderChance: 0,
			thinkDelayMs: 1450,
		},
	},
	{
		id: 'fischer',
		category: 'gm',
		name: 'Bobby Fischer',
		shortName: 'Fischer',
		elo: 2550,
		level: 16,
		difficultyPips: 5,
		tierLabel: 'GM · PRECISIÓN',
		responseTempo: '~1–2 s',
		piece: 'b',
		era: '1972',
		origin: 'Reikiavik',
		epithet: 'Claridad feroz',
		style: 'Repertorio afilado y técnica sin concesiones',
		bio: 'Busca la verdad objetiva en cada posición. Presiona desde la jugada uno, castiga la menor imprecisión y nunca suelta una ventaja ganadora.',
		monogram: 'BF',
		engine: {
			uciElo: 2550,
			skillLevel: 19,
			depth: 13,
			movetimeMs: 800,
			multiPv: 1,
			blunderChance: 0,
			thinkDelayMs: 1550,
		},
	},
	{
		id: 'kasparov',
		category: 'gm',
		name: 'Garry Kasparov',
		shortName: 'Kasparov',
		elo: 2650,
		level: 17,
		difficultyPips: 5,
		tierLabel: 'GM · LEYENDA',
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
	{
		id: 'carlsen',
		category: 'gm',
		name: 'Magnus Carlsen',
		shortName: 'Carlsen',
		elo: 2750,
		level: 18,
		difficultyPips: 5,
		tierLabel: 'GM · ÉLITE',
		responseTempo: '~1–2 s',
		piece: 'q',
		era: '2013',
		origin: 'Tønsberg',
		epithet: 'El finalista infinito',
		style: 'Aprieta posiciones iguales hasta que cedés',
		bio: 'Rehúye las tablas cómodas. Te saca de la teoría con jugadas prácticas y exprime cada milímetro del tablero hasta que el cansancio decide.',
		monogram: 'MC',
		engine: {
			uciElo: 2750,
			skillLevel: 20,
			depth: 15,
			movetimeMs: 920,
			multiPv: 1,
			blunderChance: 0,
			thinkDelayMs: 1650,
		},
	},
];

export function getRivalById(id: string): ChessRival {
	return RIVALS.find((rival) => rival.id === id) ?? RIVALS.find((r) => r.id === DEFAULT_RIVAL_ID) ?? RIVALS[0];
}
