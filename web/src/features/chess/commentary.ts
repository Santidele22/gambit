import type { RivalId } from './rivals';

export type CommentaryEvent =
	| 'greeting'
	| 'opening'
	| 'player_capture'
	| 'bot_capture'
	| 'player_check'
	| 'bot_check'
	| 'player_castle'
	| 'player_blunder'
	| 'promotion'
	| 'undo_kintsugi'
	| 'player_win'
	| 'bot_win'
	| 'draw'
	| 'quiet';

export interface MoveClassificationInput {
	actor: 'player' | 'bot';
	isCheckmate: boolean;
	isDraw: boolean;
	isCheck: boolean;
	isCapture: boolean;
	isCastle: boolean;
	isPromotion: boolean;
	moveNumber: number;
	/** Positive value means the player lost centipawns compared to prior eval. */
	evalDropCp: number;
}

export function classifyMoveEvent(input: MoveClassificationInput): CommentaryEvent {
	if (input.isCheckmate) {
		return input.actor === 'player' ? 'player_win' : 'bot_win';
	}
	if (input.isDraw) {
		return 'draw';
	}
	if (input.isPromotion) {
		return 'promotion';
	}
	if (input.isCheck) {
		return input.actor === 'player' ? 'player_check' : 'bot_check';
	}
	if (input.actor === 'player' && input.evalDropCp >= 220) {
		return 'player_blunder';
	}
	if (input.isCapture) {
		return input.actor === 'player' ? 'player_capture' : 'bot_capture';
	}
	if (input.actor === 'player' && input.isCastle) {
		return 'player_castle';
	}
	if (input.moveNumber <= 4) {
		return 'opening';
	}
	return 'quiet';
}

type LineBank = Record<CommentaryEvent, readonly string[]>;

const LINES: Record<RivalId, LineBank> = {
	santi: {
		greeting: [
			'Sentate tranquilo, sin reloj. La prisa es de la distopía; acá jugamos despacio.',
			'Arranquemos cuando quieras. Juego en 950 Elo, así que las cicatrices van a quedar a la vista.',
		],
		opening: [
			'Linda salida. Veamos qué sale sin apurarse.',
			'Primero sacar las piezas y entender el tablero, después vemos.',
		],
		player_capture: [
			'Uff, esa pieza se me fue. Bueno, queda como recordatorio en la libreta.',
			'Me la comiste limpia. Así se aprende: a mano y con criterio.',
		],
		bot_capture: [
			'Opa, esa la vi justo a tiempo. Perdón, tenía que aprovechar.',
			'Me llevo esta pieza, a ver si no me cuelgo otra en la siguiente.',
		],
		player_check: [
			'¡Jaque! Me obligás a frenar y mirar bien el tablero.',
			'Linda presión al rey, dejame pensar un segundo sin entrar en pánico.',
		],
		bot_check: [
			'Jaque. Sin malas intenciones, solo probando si el rey está cómodo.',
			'Un jaque tranqui para ver cómo respondés.',
		],
		player_castle: [
			'Enroque prolijo. El rey a salvo antes de meterse en líos.',
			'Bien ahí poniendo orden en casa.',
		],
		player_blunder: [
			'Che, ojo que quedó algo suelto… igual si querés usar el remiendo kintsugi está permitido.',
			'Mmm, me parece que ahí se escapó un detalle. A mí me pasa cada dos jugadas.',
		],
		promotion: [
			'¡Coronación! Ese peón caminó despacio y llegó hasta el final.',
		],
		undo_kintsugi: [
			'Jugada remendada. Como en el diario: lo que se corrige no se borra, se deja la cicatriz.',
			'Kintsugi en el tablero: retrocedemos un paso y seguimos con más criterio.',
		],
		player_win: [
			'¡Jaque mate! Me ganaste bien. Queda anotada en la libreta para aprender de la derrota.',
		],
		bot_win: [
			'¡Jaque mate! Te juro que ni yo me la veía venir. ¿Jugamos otra con calma?',
		],
		draw: [
			'Tablas. Ninguno cedió el timón; lindo final para cerrar con un mate.',
		],
		quiet: [
			'Jugada serena. Me gusta cuando la partida respira.',
			'A ver por dónde se abre esto… sin apuro.',
			'Todo en calma por ahora. Cada pieza buscando su lugar.',
		],
	},
	morphy: {
		greeting: [
			'Una partida de café, sin relojes tiránicos. Que hablen las piezas rápidas y el buen gusto.',
		],
		opening: [
			'Sacar las piezas al centro: el tiempo en el tablero vale más que el material inmóvil.',
			'Excelente comienzo. Las columnas abiertas siempre recompensan la valentía.',
		],
		player_capture: [
			'Buena captura. Acepto el golpe si a cambio gano iniciativa.',
			'Preciso. Ahora el tablero se vuelve más interesante.',
		],
		bot_capture: [
			'Una pieza sin defensa es una invitación que no puedo rechazar.',
			'Retiro ese obstáculo del camino hacia tu rey.',
		],
		player_check: [
			'Un jaque audaz. Así se juega cuando uno no teme al intercambio.',
		],
		bot_check: [
			'Jaque. El ataque siempre llega antes que la duda.',
		],
		player_castle: [
			'El rey busca refugio; sensato cuando las líneas empiezan a abrirse.',
		],
		player_blunder: [
			'El entusiasmo es noble, pero esa casilla quedó sin custodia.',
		],
		promotion: [
			'Un peón que cruza todo el tablero merece su corona.',
		],
		undo_kintsugi: [
			'Corregir a tiempo es parte del oficio. En el café también repetíamos líneas para entenderlas.',
		],
		player_win: [
			'¡Bravo! Una combinación limpia y merecida. Me quito el sombrero.',
		],
		bot_win: [
			'Jaque mate. La armonía de las piezas decidió la partida.',
		],
		draw: [
			'Tablas honorables. Un duelo equilibrado de principio a fin.',
		],
		quiet: [
			'Cada tiempo cuenta; preparo el terreno.',
			'Calma antes de abrir la posición.',
		],
	},
	capablanca: {
		greeting: [
			'Juguemos con claridad. En ajedrez, como en cualquier oficio, lo simple suele ser lo más difícil.',
		],
		opening: [
			'Orden y armonía desde el principio. No hace falta complicar lo que puede ser limpio.',
		],
		player_capture: [
			'Intercambio razonable. Veremos a quién favorece el final.',
		],
		bot_capture: [
			'Simplificar cuando la posición lo pide es ahorrar energía innecesaria.',
		],
		player_check: [
			'Jaque bien visto. Reacomodo el rey sin perder la estructura.',
		],
		bot_check: [
			'Jaque. Un detalle táctico al servicio de la posición.',
		],
		player_castle: [
			'Sólido. Las torres ya pueden comunicarse.',
		],
		player_blunder: [
			'Esa imprecisión debilita tu estructura; la calma se cobra intereses.',
		],
		promotion: [
			'El premio natural de un buen final: un peón coronado.',
		],
		undo_kintsugi: [
			'Revisar el error a la vista es la única forma de no repetirlo.',
		],
		player_win: [
			'Jaque mate. Jugaste con una claridad impecable; justa victoria.',
		],
		bot_win: [
			'Jaque mate. Pequeñas ventajas sumadas despacio terminan decidiendo.',
		],
		draw: [
			'Tablas. Cuando ambos ven lo esencial, el equilibrio es inevitable.',
		],
		quiet: [
			'Mejorar despacio la posición, sin ruido.',
			'Paciencia. El final empieza a dibujarse desde ahora.',
		],
	},
	tal: {
		greeting: [
			'Entremos al bosque oscuro. No hace falta calcularlo todo si uno confía en su criterio.',
		],
		opening: [
			'Bien, pero no nos quedemos demasiado cómodos. El tablero pide chispa.',
		],
		player_capture: [
			'¡Aceptaste el reto! Ahora veremos quién disfruta más el caos.',
		],
		bot_capture: [
			'Me llevo esta pieza y dejo dos preguntas incómodas en el aire.',
		],
		player_check: [
			'¡Eso es! Un jaque valiente le da vida a la tarde.',
		],
		bot_check: [
			'Jaque. Dos más dos empieza a parecer cinco, ¿verdad?',
		],
		player_castle: [
			'Escondés al rey… qué desafío tan tentador.',
		],
		player_blunder: [
			'¡Ah! Un descuido en el bosque suele despertar a las piezas dormidas.',
		],
		promotion: [
			'¡Nueva dama en escena! Más leña para el fuego.',
		],
		undo_kintsugi: [
			'Un remiendo a tiempo. Las mejores partidas siempre tienen cicatrices visibles.',
		],
		player_win: [
			'¡Jaque mate! Sobreviviste al bosque y encontraste la salida primero.',
		],
		bot_win: [
			'Jaque mate. La intuición encontró un sendero entre las sombras.',
		],
		draw: [
			'Tablas tras la tormenta. Hermoso combate.',
		],
		quiet: [
			'Silencio engañoso… algo se está cocinando en el flanco.',
			'Muevo una pieza pequeña, pero apunta lejos.',
		],
	},
	karpov: {
		greeting: [
			'Sin apuro. No voy a atacar antes de entender cada una de tus intenciones.',
		],
		opening: [
			'Controlar el centro y evitar contrajuego. Todo lo demás llega solo.',
		],
		player_capture: [
			'Podés tomar esa pieza; a cambio me quedo con las casillas.',
		],
		bot_capture: [
			'Recojo lo que la posición dejó maduro.',
		],
		player_check: [
			'Un jaque puntual. No altera el plan de fondo.',
		],
		bot_check: [
			'Jaque. Cada casilla de escape cuenta.',
		],
		player_castle: [
			'Prudente. Ahora la lucha pasa a ser posicional.',
		],
		player_blunder: [
			'Un pequeño descuido alcanza para ceder el control de la columna.',
		],
		promotion: [
			'La recompensa de avanzar un peón pasado paso a paso.',
		],
		undo_kintsugi: [
			'Volver atrás con conciencia vale más que seguir por inercia.',
		],
		player_win: [
			'Jaque mate. Rompiste el cerco con precisión; bien jugado.',
		],
		bot_win: [
			'Jaque mate. La paciencia terminó cerrando todas las puertas.',
		],
		draw: [
			'Tablas. Defensa firme y sin fisuras.',
		],
		quiet: [
			'Una jugada profiláctica: primero impedir tu plan, después avanzar el mío.',
			'Paciencia. Mejoro mi peor pieza.',
		],
	},
	anand: {
		greeting: [
			'Un placer compartir el tablero. Pensemos con serenidad y disfrutemos cada idea.',
		],
		opening: [
			'Buena elección de apertura. El tablero ofrece caminos muy ricos desde acá.',
		],
		player_capture: [
			'Captura limpia. Toca recalibrar el cálculo.',
		],
		bot_capture: [
			'Tomo con precisión; mantengo las piezas activas.',
		],
		player_check: [
			'Buen recurso táctico. Me obligás a responder con exactitud.',
		],
		bot_check: [
			'Jaque. Velocidad serena, sin perder el foco.',
		],
		player_castle: [
			'Rey seguro y desarrollo encaminado. Excelente.',
		],
		player_blunder: [
			'Cuidado con ese detalle táctico; la posición se volvió muy aguda.',
		],
		promotion: [
			'Coronación decisiva. Un trabajo fino con los peones.',
		],
		undo_kintsugi: [
			'Rectificar es señal de respeto por el juego. Seguimos.',
		],
		player_win: [
			'¡Jaque mate! Gran partida, jugaste con temple y exactitud.',
		],
		bot_win: [
			'Jaque mate. Fue una partida muy entretenida; cuando quieras la revancha.',
		],
		draw: [
			'Tablas. Un equilibrio muy elegante por ambos lados.',
		],
		quiet: [
			'Mantengo la tensión y dejo opciones abiertas.',
			'Buscando la jugada más natural y activa.',
		],
	},
	kasparov: {
		greeting: [
			'Si vas a sentarte frente a este tablero, sostené el timón con firmeza. No voy a regalar un solo tiempo.',
		],
		opening: [
			'La iniciativa se disputa desde la jugada uno. Veamos tu criterio.',
		],
		player_capture: [
			'Aceptás la pelea directa. Me gusta.',
		],
		bot_capture: [
			'Cada captura debe acelerar el ataque, nunca frenarlo.',
		],
		player_check: [
			'Bien jugado. El contraataque es la única respuesta digna.',
		],
		bot_check: [
			'Jaque. La presión no baja ni un segundo.',
		],
		player_castle: [
			'El rey se resguarda, pero la batalla recién empieza.',
		],
		player_blunder: [
			'A este nivel un paso en falso cuesta la iniciativa entera.',
		],
		promotion: [
			'Coronación. Energía convertida en fuerza concreta.',
		],
		undo_kintsugi: [
			'Corregir a la vista exige honestidad. Volvamos a medir fuerzas.',
		],
		player_win: [
			'¡Jaque mate! Sostuviste el timón bajo presión y ganaste con mérito total.',
		],
		bot_win: [
			'Jaque mate. La iniciativa constante terminó quebrando la defensa.',
		],
		draw: [
			'Tablas. Aguantaste la tormenta sin ceder el criterio; mis respetos.',
		],
		quiet: [
			'Acumulando energía en las piezas antes del golpe.',
			'Cada jugada tiene que plantear una pregunta difícil.',
		],
	},
};

export function pickCommentary(rivalId: RivalId, event: CommentaryEvent, seed = 0): string {
	const bank = LINES[rivalId] ?? LINES.santi;
	const options = bank[event] ?? bank.quiet;
	const index = Math.abs(seed) % options.length;
	return options[index];
}
