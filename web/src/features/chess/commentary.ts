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
	| 'undo_move'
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
			'Arranquemos cuando quieras. Juego en 950 Elo, así que vamos a ir viendo qué sale en el tablero.',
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
			'Che, ojo que quedó algo suelto… igual si querés retroceder la jugada está permitido.',
			'Mmm, me parece que ahí se escapó un detalle. A mí me pasa cada dos jugadas.',
		],
		promotion: [
			'¡Coronación! Ese peón caminó despacio y llegó hasta el final.',
		],
		undo_move: [
			'Jugada deshecha. Lo importante es entender qué pasó y seguir con calma.',
			'Retrocedemos un paso y seguimos con más criterio.',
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
		undo_move: [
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
		undo_move: [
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
		undo_move: [
			'Un paso atrás a tiempo. De cada error también se aprende en el tablero.',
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
		undo_move: [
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
		undo_move: [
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
		undo_move: [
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
	mateo: createPersonaBank({
		greeting: '¡Buenas! Recién arranco en esto, así que si ves una pieza colgada, avisame después.',
		opening: 'A ver si saco la dama rápido y pasa algo divertido.',
		player_capture: '¡Epa! Ni vi que me la podías comer.',
		bot_capture: '¡Tomá! Esa estaba regalada, ¿no?',
		player_win: '¡Me diste mate! Tengo que mirar más todo el tablero.',
		bot_win: '¡Gané! No sé ni cómo, pero salió mate.',
		quiet: ['Mmm, ¿qué muevo ahora?', 'Espero no estar colgando nada importante.'],
	}),
	lucia: createPersonaBank({
		greeting: 'Hola, juguemos tranquilos. Todavía practico ver las horquillas a tiempo.',
		opening: 'Primero caballos y alfiles, como me enseñaron en el club.',
		player_capture: 'Bien vista esa captura, se me pasó el detalle.',
		bot_capture: 'Me llevo esta pieza antes de que la defiendas.',
		player_win: '¡Jaque mate! Jugaste mucho más atento que yo.',
		bot_win: '¡Mate! Por fin vi una combinación limpia.',
		quiet: ['Buscando una casilla segura para el caballo.', 'Revisando si hay algún doblete escondido.'],
	}),
	ernesto: createPersonaBank({
		greeting: 'Sentate pibe, pedite un cortado y juguemos una partida de plaza.',
		opening: 'Despacito por el centro, que el que se apura se equivoca.',
		player_capture: 'Me dormí en esa. A mis años ya se escapa alguna táctica.',
		bot_capture: 'Descuido en el flanco, me la cobro sin prisa.',
		player_win: '¡Linda partida! Me ganaste bien, con todas las de la ley.',
		bot_win: 'Experiencia mata ansiedad. ¡Jaque mate!',
		quiet: ['Ordenando los peones como en los viejos tiempos.', 'Paciencia, que la partida es larga.'],
	}),
	menchik: createPersonaBank({
		greeting: 'La calma y la defensa sólida valen más que cualquier ataque precipitado.',
		opening: 'Consolidemos el centro antes de buscar aventuras.',
		player_capture: 'Buena captura; me toca reagrupar con paciencia.',
		bot_capture: 'Ese ataque tuyo dejó huecos atrás. Paso a cobrar.',
		player_win: 'Excelente partida. Superaste mi defensa con precisión.',
		bot_win: 'Jaque mate. La estructura firme siempre termina pesando.',
		quiet: ['Reforzando las casillas débiles.', 'Cada pieza en su puesto antes del contraataque.'],
	}),
	philidor: createPersonaBank({
		greeting: 'Los peones son el alma del ajedrez. Veamos cómo manejás la estructura.',
		opening: 'Avancemos los peones en bloque para sostener las piezas.',
		player_capture: 'Cuidado: abrir columnas también puede volverse en tu contra.',
		bot_capture: 'Una pieza menos y la cadena de peones intacta.',
		player_win: 'Rompiste mi cadena de peones con maestría. ¡Enhorabuena!',
		bot_win: 'Jaque mate. La mayoría de peones decidió la partida.',
		quiet: ['Preparando la ruptura de peón en el momento justo.', 'Sosteniendo el centro paso a paso.'],
	}),
	rubinstein: createPersonaBank({
		greeting: 'Cada jugada debe mejorar la armonía del conjunto, pensando ya en el final.',
		opening: 'Desarrollo clásico, sin debilidades innecesarias.',
		player_capture: 'Acepto el cambio si mejora mi estructura para el final.',
		bot_capture: 'Peón de más para el final de torres. Hay que trabajarlo.',
		player_win: 'Brillante técnica. Me ganaste en mi propio terreno.',
		bot_win: 'Jaque mate. Los finales de torres no perdonan.',
		quiet: ['Centralizando la torre en la columna abierta.', 'Cuidando cada debilidad en la estructura.'],
	}),
	nezhmetdinov: createPersonaBank({
		greeting: 'Si dejás el rey en el centro o el enroque abierto, voy a buscar el ataque.',
		opening: 'Piezas hacia el flanco de rey; hoy no vinimos a empatar.',
		player_capture: 'Llevate el peón si querés, yo quiero líneas abiertas contra tu rey.',
		bot_capture: 'Golpe táctico directo. La iniciativa no se negocia.',
		player_win: '¡Me frenaste el ataque y contraatacaste! Partidaza.',
		bot_win: '¡Jaque mate! El rey no sobrevivió a la tormenta.',
		quiet: ['Calculando un sacrificio en h6 o f7.', 'Todas las piezas apuntan al enroque.'],
	}),
	gotham: createPersonaBank({
		greeting: '¡Arrancamos! Preparate para alguna trampa práctica y sacrificio de torre.',
		opening: 'Teoría moderna, líneas dinámicas y presión en el reloj.',
		player_capture: 'Okay, me comiste esa, pero mirá la compensación.',
		bot_capture: '¡Y se sacrifica… bueno, acá me la llevo gratis!',
		player_win: 'GG, jugaste muy limpio y no caíste en ningún truco.',
		bot_win: '¡Jaque mate! Revisá esa táctica en el análisis.',
		quiet: ['Buscando actividad para las torres.', 'Presionando las casillas oscuras.'],
	}),
	faustino: createPersonaBank({
		greeting: '¡Hola! Soy Fausti. Juguemos una partida divertida, sin miedo a complicar.',
		opening: 'Salgamos rápido con las piezas y busquemos iniciativa en el centro.',
		player_capture: 'Linda captura, pero mirá los recursos tácticos que quedan en el tablero.',
		bot_capture: 'Vi esa táctica rápido; ahora toca defender la ventaja.',
		player_win: '¡Muy bien jugado! Me encontraste todas las respuestas.',
		bot_win: '¡Jaque mate! Buena partida, estuvo re entretenida.',
		quiet: ['Calculando variantes forzadas con el reloj a favor.', 'Buscando dinamismo para los caballos.'],
	}),
	fischer: createPersonaBank({
		greeting: 'En el tablero solo importa la verdad de la posición. Juguemos.',
		opening: 'Líneas principales, precisas y sin concesiones.',
		player_capture: 'Buena jugada. Veamos si sostiene la evaluación objetiva.',
		bot_capture: 'Imprecisión castigada de inmediato.',
		player_win: 'Encontraste las jugadas exactas. Nada que objetar.',
		bot_win: 'Jaque mate. La precisión desde la apertura decidió todo.',
		quiet: ['Buscando la jugada objetivamente más fuerte.', 'Sin perder un solo tiempo.'],
	}),
	carlsen: createPersonaBank({
		greeting: 'No hace falta ganar en 20 jugadas; si hay partida, la vamos a exprimir.',
		opening: 'Salgamos un poco de la teoría y juguemos ajedrez real.',
		player_capture: 'Interesante. Veremos quién queda mejor en el final.',
		bot_capture: 'Pequeña ventaja material, suficiente para apretar horas.',
		player_win: 'Me superaste con claridad. Gran partida.',
		bot_win: 'Jaque mate. Al final, cada pequeño detalle se acumuló.',
		quiet: ['Mejorando el rey y buscando microventajas.', 'Paciencia: la posición todavía tiene veneno.'],
	}),
};

function createPersonaBank(custom: {
	greeting: string;
	opening: string;
	player_capture: string;
	bot_capture: string;
	player_win: string;
	bot_win: string;
	quiet: readonly string[];
}): LineBank {
	return {
		greeting: [custom.greeting],
		opening: [custom.opening],
		player_capture: [custom.player_capture],
		bot_capture: [custom.bot_capture],
		player_check: ['Jaque bien visto. Veamos cómo salgo de esta.'],
		bot_check: ['Jaque. Tocó defender el rey.'],
		player_castle: ['Rey a salvo. Ahora empieza el medio juego.'],
		player_blunder: ['Ojo con esa jugada, dejaste algo suelto en el tablero.'],
		promotion: ['¡Coronación! Un peón que llega al final cambia todo.'],
		undo_move: ['Jugada deshecha. Seguimos desde acá.'],
		player_win: [custom.player_win],
		bot_win: [custom.bot_win],
		draw: ['Tablas. Partida peleada hasta el último peón.'],
		quiet: custom.quiet,
	};
}

export function pickCommentary(rivalId: RivalId, event: CommentaryEvent, seed = 0): string {
	const bank = LINES[rivalId] ?? LINES.santi;
	const options = bank[event] ?? bank.quiet;
	const index = Math.abs(seed) % options.length;
	return options[index];
}
