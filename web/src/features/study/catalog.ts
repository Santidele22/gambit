export type DrillLevel = 'principiante' | 'intermedio' | 'avanzado';

export interface DrillLevelMeta {
	id: DrillLevel;
	label: string;
	eloRange: string;
}

export const DRILL_LEVELS: readonly DrillLevelMeta[] = [
	{ id: 'principiante', label: 'Principiante', eloRange: '600–1000 Elo' },
	{ id: 'intermedio', label: 'Intermedio', eloRange: '1000–1500 Elo' },
	{ id: 'avanzado', label: 'Avanzado', eloRange: '1500+ Elo' },
];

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
	level: DrillLevel;
	color: 'w' | 'b';
	clubRange: string;
	fen: string;
	keyMoveUci: string;
	plan: string;
}

export interface StrategyOption {
	label: string;
	moveUci: string;
}

export interface StrategyDrill {
	id: string;
	level: DrillLevel;
	title: string;
	question: string;
	fen: string;
	options: readonly StrategyOption[];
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
	// Principiante (600–1000 Elo)
	{
		id: 'italian-club',
		name: 'Apertura Italiana',
		level: 'principiante',
		color: 'w',
		clubRange: '600–1000 Elo',
		fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
		keyMoveUci: 'e1g1',
		plan: 'Enrocar corto rápido, preparar c3 + d4 para golpear el centro y evitar trucos sobre f2.',
	},
	{
		id: 'london-system',
		name: 'Sistema Londres',
		level: 'principiante',
		color: 'w',
		clubRange: '600–1000 Elo',
		fen: 'rnbqkb1r/ppp1pppp/5n2/3p4/3P1B2/5N2/PPP1PPPP/RN1QKB1R w KQkq - 2 3',
		keyMoveUci: 'e2e3',
		plan: 'Sostener d4 con e3 y c3, sacar el alfil a d3 y enrocar con una estructura sólida.',
	},
	{
		id: 'two-knights-counter',
		name: 'Defensa de los Dos Caballos',
		level: 'principiante',
		color: 'b',
		clubRange: '600–1000 Elo',
		fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4',
		keyMoveUci: 'd7d5',
		plan: 'Bloquear la diagonal sobre f7 con d5 y buscar actividad rápida con las piezas menores.',
	},
	// Intermedio (1000–1500 Elo)
	{
		id: 'ruy-lopez-club',
		name: 'Ruy López / Española',
		level: 'intermedio',
		color: 'w',
		clubRange: '1000–1500 Elo',
		fen: 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',
		keyMoveUci: 'b5a4',
		plan: 'Retirar el alfil a a4, enrocar, poner Te1 y construir el centro con c3 + d4.',
	},
	{
		id: 'caro-kann-club',
		name: 'Defensa Caro-Kann',
		level: 'intermedio',
		color: 'b',
		clubRange: '1000–1500 Elo',
		fen: 'rnbqkbnr/pp2pppp/2p5/3p4/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 3',
		keyMoveUci: 'd5e4',
		plan: 'Tomar en e4 para liberar el alfil de c8 antes de jugar e6 y mantener una estructura sólida.',
	},
	{
		id: 'queens-gambit-declined',
		name: 'Gambito de Dama Rehusado',
		level: 'intermedio',
		color: 'w',
		clubRange: '1000–1500 Elo',
		fen: 'rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3',
		keyMoveUci: 'b1c3',
		plan: 'Presionar d5 con Cc3 y Ag5, desarrollando el flanco de dama antes de definir la tensión.',
	},
	// Avanzado (1500+ Elo)
	{
		id: 'nimzo-indian',
		name: 'Defensa Nimzo-India',
		level: 'avanzado',
		color: 'w',
		clubRange: '1500+ Elo',
		fen: 'rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 2 4',
		keyMoveUci: 'e2e3',
		plan: 'Completar el desarrollo del flanco de rey con e3, Ad3 y Cf3 manteniendo flexibilidad central.',
	},
	{
		id: 'catalan-opening',
		name: 'Apertura Catalana',
		level: 'avanzado',
		color: 'w',
		clubRange: '1500+ Elo',
		fen: 'rnbqkb1r/ppp2ppp/4pn2/3p4/2PP4/6P1/PP2PP1P/RNBQKBNR w KQkq - 0 4',
		keyMoveUci: 'f1g2',
		plan: 'Fianchettar el alfil en g2 para presionar a largo plazo la gran diagonal y el flanco de dama.',
	},
	{
		id: 'sicilian-najdorf',
		name: 'Defensa Siciliana Najdorf',
		level: 'avanzado',
		color: 'w',
		clubRange: '1500+ Elo',
		fen: 'rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 6',
		keyMoveUci: 'f1e2',
		plan: 'Desarrollar con Ae2 o Ae3 preparando el enroque y controlando la casilla d5 frente a ...e5.',
	},
];

export const STRATEGY_DRILLS: readonly StrategyDrill[] = [
	// Principiante (600–1000 Elo)
	{
		id: 'fast-castle',
		level: 'principiante',
		title: 'Seguridad del rey',
		question: 'Las blancas ya desarrollaron caballo y alfil. ¿Qué jugada sigue los principios clásicos de apertura?',
		fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 4',
		options: [
			{ label: 'Enrocar corto (O-O) para poner al rey a salvo', moveUci: 'e1g1' },
			{ label: 'Lanzar el peón de h4 sin terminar el desarrollo', moveUci: 'h2h4' },
			{ label: 'Saltar con el caballo a g5 buscando un ataque prematuro', moveUci: 'f3g5' },
		],
		correctIndex: 0,
		explanation: 'Enrocar temprano protege al rey y conecta la torre de h1 para el medio juego.',
	},
	{
		id: 'center-control',
		level: 'principiante',
		title: 'Dominio del centro',
		question: 'Tras 1.e4 e5 2.Cf3 Cc6 3.Ac4 Ac5, ¿cómo preparan las blancas un centro fuerte?',
		fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1 w kq - 5 4',
		options: [
			{ label: 'Jugar c3 para apoyar la ruptura d4', moveUci: 'c2c3' },
			{ label: 'Avanzar a4 sin propósito en el flanco', moveUci: 'a2a4' },
			{ label: 'Retirar el alfil a b3 sin amenaza', moveUci: 'c4b3' },
		],
		correctIndex: 0,
		explanation: 'c3 prepara d4 con ganancia de tiempo sobre el alfil de c5 y construye el centro clásico.',
	},
	{
		id: 'develop-piece',
		level: 'principiante',
		title: 'No mover la misma pieza dos veces',
		question: 'En esta apertura abierta, ¿qué pieza conviene activar ahora?',
		fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 4 4',
		options: [
			{ label: 'Desarrollar el alfil a b5 (Ab5) presionando al caballo', moveUci: 'f1b5' },
			{ label: 'Retroceder el caballo a g1', moveUci: 'f3g1' },
			{ label: 'Avanzar g4 debilitando el futuro enroque', moveUci: 'g2g4' },
		],
		correctIndex: 0,
		explanation: 'Cada jugada de apertura debe desarrollar una nueva pieza hacia el centro o preparar el enroque.',
	},
	// Intermedio (1000–1500 Elo)
	{
		id: 'worst-piece',
		level: 'intermedio',
		title: 'Mejorar la peor pieza',
		question: 'En esta estructura tranquila de Italiana, ¿cuál es el plan estratégico más sano para las blancas?',
		fen: 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 w - - 0 7',
		options: [
			{ label: 'Lanzar h4 sin terminar el desarrollo', moveUci: 'h2h4' },
			{ label: 'Llevar el caballo de b1 a d2 (Cd2) rumbo a f1–g3', moveUci: 'b1d2' },
			{ label: 'Cambiar el alfil activo de c4 por el de e6 sin necesidad', moveUci: 'c4b3' },
		],
		correctIndex: 1,
		explanation: 'En posiciones cerradas o tranquilas, mejorar la pieza inactiva (Cb1–d2–f1–g3) vale más que un ataque prematuro.',
	},
	{
		id: 'weak-square',
		level: 'intermedio',
		title: 'Control de casilla central',
		question: '¿Qué principio guía mejor el medio juego cuando tenés control sobre la casilla fuerte e5?',
		fen: 'r2q1rk1/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQ1RK1 w - - 0 9',
		options: [
			{ label: 'Instalar el caballo en la casilla fuerte e5 (Ce5)', moveUci: 'f3e5' },
			{ label: 'Debilitar el enroque empujando g4', moveUci: 'g2g4' },
			{ label: 'Esconder el rey en h1 sin propósito', moveUci: 'g1h1' },
		],
		correctIndex: 0,
		explanation: 'Un puesto avanzado estable en e5 ata a las piezas rivales y crea presión sobre el flanco de rey.',
	},
	{
		id: 'open-file',
		level: 'intermedio',
		title: 'Disputar la columna abierta',
		question: 'El centro se abrió en la columna c. ¿Cómo luchan las blancas por la iniciativa?',
		fen: 'r2q1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 11',
		options: [
			{ label: 'Ocupar la columna abierta con la torre (Tc1)', moveUci: 'a1c1' },
			{ label: 'Avanzar a3 sin plan en el flanco', moveUci: 'a2a3' },
			{ label: 'Retroceder el caballo de c3 a b1', moveUci: 'c3b1' },
		],
		correctIndex: 0,
		explanation: 'Las torres pertenecen a las columnas abiertas o semiabiertas para infiltrarse en séptima o restringir al rival.',
	},
	// Avanzado (1500+ Elo)
	{
		id: 'minority-attack',
		level: 'avanzado',
		title: 'Ataque de minorías',
		question: 'En esta estructura Carlsbad del Gambito de Dama, ¿cuál es el plan clásico de las blancas en el flanco de dama?',
		fen: 'r2q1rk1/pp1nbppp/2p1pn2/3p2B1/2PP4/2N1PN2/PP3PPP/R2Q1RK1 w - - 0 10',
		options: [
			{ label: 'Preparar b4–b5 con Tb1 o a3 para crear debilidades en c6/d5', moveUci: 'a1b1' },
			{ label: 'Cerrar el flanco con c5 regalando la casilla e5 y el centro', moveUci: 'c4c5' },
			{ label: 'Avanzar g4 en el flanco donde no tenemos ventaja', moveUci: 'g2g4' },
		],
		correctIndex: 0,
		explanation: 'El ataque de minorías (Tb1 + b4–b5) busca dejar al negro con un peón retrasado en c6 o aislado en d5.',
	},
	{
		id: 'prophylaxis',
		level: 'avanzado',
		title: 'Profilaxis antes de atacar',
		question: 'Las negras amenazan ...Ag4 clavando el caballo o ...b5. ¿Qué jugada profiláctica mejora tu posición?',
		fen: 'r1bq1rk1/1p2bppp/p1np1n2/4p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 8',
		options: [
			{ label: 'Jugar h3 para evitar la clavada en g4', moveUci: 'h2h3' },
			{ label: 'Sacrificar el alfil en f7 sin apoyo', moveUci: 'c4f7' },
			{ label: 'Mover la torre a e1 dejando g4 libre', moveUci: 'f1e1' },
		],
		correctIndex: 0,
		explanation: 'La profilaxis (h3 o a4 según la línea) neutraliza las ideas activas del rival antes de iniciar el propio plan.',
	},
	{
		id: 'central-break',
		level: 'avanzado',
		title: 'Ruptura central oportuna',
		question: 'Las piezas blancas están coordinadas y el rey rival aún busca consolidar. ¿Cómo abrir líneas?',
		fen: 'r1bq1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 9',
		options: [
			{ label: 'Romper en el centro con e4 cuando las piezas ya están listas', moveUci: 'e3e4' },
			{ label: 'Jugar h3 pasivamente sin tensión', moveUci: 'h2h3' },
			{ label: 'Jugar a3 pasivamente sin buscar ruptura', moveUci: 'a2a3' },
		],
		correctIndex: 0,
		explanation: 'Cuando tus piezas están desarrolladas y el centro está tenso, la ruptura e4 abre diagonales y columnas a tu favor.',
	},
];
