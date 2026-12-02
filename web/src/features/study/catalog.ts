export interface EndgameDrill {
	id: string;
	title: string;
	goal: string;
	tip: string;
	fen: string;
	playerColor: 'w' | 'b';
}

export interface TacticDrill {
	id: string;
	pattern: string;
	title: string;
	hint: string;
	fen: string;
	solutionUci: string;
}

export interface OpeningDrill {
	id: string;
	name: string;
	color: 'w' | 'b';
	clubRange: string;
	fen: string;
	plan: string;
}

export interface StrategyDrill {
	id: string;
	title: string;
	question: string;
	fen: string;
	options: readonly string[];
	correctIndex: number;
	explanation: string;
}

export const ENDGAME_DRILLS: readonly EndgameDrill[] = [
	{
		id: 'queen-mate',
		title: 'Mate básico con Dama y Rey',
		goal: 'Dar jaque mate sin ahogar al rey rival.',
		tip: 'Encerrá al rey en el borde como si la dama fuera un caballo a distancia, y acercá tu rey.',
		fen: '8/8/8/4k3/8/8/2Q5/4K3 w - - 0 1',
		playerColor: 'w',
	},
	{
		id: 'rook-mate',
		title: 'Mate con Torre y Rey',
		goal: 'Cortar al rey rival fila por fila hasta el mate.',
		tip: 'Usá la torre para cortar la fila y ganá la oposición con tu rey.',
		fen: '8/8/8/3k4/8/8/1R6/4K3 w - - 0 1',
		playerColor: 'w',
	},
	{
		id: 'king-pawn-opposition',
		title: 'Rey y peón: ganar la oposición',
		goal: 'Coronar el peón avanzando con tu rey por delante.',
		tip: 'Poné tu rey delante del peón antes de empujarlo; la oposición directa decide.',
		fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
		playerColor: 'w',
	},
	{
		id: 'lucena-bridge',
		title: 'Final de torres: posición de Lucena',
		goal: 'Construir el puente y coronar el peón de e7.',
		tip: 'Primero alejá al rey negro con jaque y prepará la torre en la cuarta fila.',
		fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
		playerColor: 'w',
	},
];

export const TACTIC_DRILLS: readonly TacticDrill[] = [
	{
		id: 'mate-in-1-backrank',
		pattern: 'Mate del pasillo',
		title: 'Debilidad en la octava fila',
		hint: 'El rey negro no tiene casillas de escape detrás de sus peones.',
		fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
		solutionUci: 'd1d8',
	},
	{
		id: 'knight-fork',
		pattern: 'Ataque doble',
		title: 'Horquilla real de caballo',
		hint: 'Buscá la casilla desde donde el caballo ataca rey y dama al mismo tiempo.',
		fen: 'r3k2r/ppp2ppp/8/3q4/8/2N5/PPP2PPP/R3K2R w KQkq - 0 1',
		solutionUci: 'c3d5',
	},
	{
		id: 'pin-bishop',
		pattern: 'Clavada',
		title: 'Clavar la dama contra el rey',
		hint: 'Una diagonal abierta une a la dama negra con su rey.',
		fen: '4k3/8/8/3q4/8/8/4B3/4K3 w - - 0 1',
		solutionUci: 'e2f3',
	},
	{
		id: 'scholars-defense',
		pattern: 'Mate en 1',
		title: 'Remate sobre f7',
		hint: 'La casilla f7 solo está defendida por el rey.',
		fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
		solutionUci: 'h5f7',
	},
];

export const OPENING_DRILLS: readonly OpeningDrill[] = [
	{
		id: 'italian-club',
		name: 'Apertura Italiana (plan de club)',
		color: 'w',
		clubRange: '950–1300 Elo',
		fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
		plan: 'Enrocar corto, preparar c3 + d4 para golpear el centro y evitar regalos en f2.',
	},
	{
		id: 'ruy-lopez-club',
		name: 'Ruy López / Española',
		color: 'w',
		clubRange: '1000–1400 Elo',
		fen: 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',
		plan: 'Retirar el alfil a a4, enrocar, poner Te1 y construir el centro con c3 + d4.',
	},
	{
		id: 'caro-kann-club',
		name: 'Defensa Caro-Kann',
		color: 'b',
		clubRange: '950–1350 Elo',
		fen: 'rnbqkbnr/pp2pppp/2p5/3p4/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 3',
		plan: 'Tomar en e4 o mantener estructura sólida, sacar el alfil de c8 antes de jugar e6.',
	},
];

export const STRATEGY_DRILLS: readonly StrategyDrill[] = [
	{
		id: 'worst-piece',
		title: 'Mejorar la peor pieza',
		question: 'En esta estructura tranquila de Italiana, ¿cuál es el plan estratégico más sano para las blancas?',
		fen: 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 w - - 0 7',
		options: [
			'Lanzar h4–h5 sin terminar el desarrollo',
			'Activar el caballo de b1 vía d2–f1–g3 o preparar b4/d4 con calma',
			'Cambiar todas las piezas menores inmediatamente',
		],
		correctIndex: 1,
		explanation: 'En posiciones cerradas/tranquilas (Capablanca y Karpov), mejorar la pieza inactiva (Cb1) vale más que un ataque prematuro.',
	},
	{
		id: 'weak-square',
		title: 'Control de la casilla central',
		question: '¿Qué principio estratégico guía mejor el medio juego cuando el rival dejó huecos en casillas centrales?',
		fen: 'r2q1rk1/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQ1RK1 w - - 0 9',
		options: [
			'Ocupar o controlar la casilla fuerte con piezas menores y disputar columnas abiertas',
			'Empujar todos los peones del enroque',
			'Mover el rey al centro en el medio juego',
		],
		correctIndex: 0,
		explanation: 'Un puesto avanzado estable para un caballo o alfil ata las piezas rivales y te da ventaja sin correr riesgos innecesarios.',
	},
];
