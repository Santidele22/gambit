interface OpeningRule {
	name: string;
	moves: readonly string[];
}

const OPENINGS: readonly OpeningRule[] = [
	{ name: 'Ruy López (Española)', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
	{ name: 'Apertura Italiana', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
	{ name: 'Apertura Escocesa', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'] },
	{ name: 'Defensa Petrov', moves: ['e4', 'e5', 'Nf3', 'Nf6'] },
	{ name: 'Gambito de Rey', moves: ['e4', 'e5', 'f4'] },
	{ name: 'Defensa Siciliana', moves: ['e4', 'c5'] },
	{ name: 'Defensa Francesa', moves: ['e4', 'e6'] },
	{ name: 'Defensa Caro-Kann', moves: ['e4', 'c6'] },
	{ name: 'Defensa Escandinava', moves: ['e4', 'd5'] },
	{ name: 'Gambito de Dama', moves: ['d4', 'd5', 'c4'] },
	{ name: 'Sistema Londres', moves: ['d4', 'd5', 'Bf4'] },
	{ name: 'Defensa India de Rey', moves: ['d4', 'Nf6', 'c4', 'g6'] },
	{ name: 'Defensa Nimzo-India', moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'] },
	{ name: 'Apertura Inglesa', moves: ['c4'] },
	{ name: 'Apertura Réti', moves: ['Nf3', 'd5'] },
	{ name: 'Peón de Rey', moves: ['e4', 'e5'] },
	{ name: 'Peón de Dama', moves: ['d4', 'd5'] },
];

export function detectOpeningName(sanMoves: readonly string[]): string {
	if (sanMoves.length === 0) return 'posición inicial';
	let bestMatch: OpeningRule | null = null;
	for (const rule of OPENINGS) {
		if (rule.moves.length > sanMoves.length) continue;
		const matches = rule.moves.every((m, idx) => sanMoves[idx] === m);
		if (matches && (!bestMatch || rule.moves.length > bestMatch.moves.length)) {
			bestMatch = rule;
		}
	}
	return bestMatch ? bestMatch.name : 'juego libre';
}

const SPANISH_PIECE_MAP: Record<string, string> = {
	K: 'R',
	Q: 'D',
	R: 'T',
	B: 'A',
	N: 'C',
};

/** Translates English SAN (e.g. `Nf3`, `Bb5`, `e8=Q+`) into Spanish notation (`Cf3`, `Ab5`, `e8=D+`). */
export function toSpanishSan(san: string): string {
	return san
		.replace(/^[KQRBN]/, (ch) => SPANISH_PIECE_MAP[ch] ?? ch)
		.replace(/=([QRBN])/, (_, ch: string) => `=${SPANISH_PIECE_MAP[ch] ?? ch}`);
}
