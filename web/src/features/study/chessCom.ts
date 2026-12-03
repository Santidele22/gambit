export interface RatingSummary {
	rating: number;
	best?: number;
	win: number;
	loss: number;
	draw: number;
}

export interface TacticsSummary {
	highest?: number;
	current?: number;
}

export interface ChessComProfile {
	username: string;
	name?: string;
	avatar?: string;
	title?: string;
	countryCode?: string;
	url: string;
}

export interface ChessComStats {
	rapid?: RatingSummary;
	blitz?: RatingSummary;
	bullet?: RatingSummary;
	tactics?: TacticsSummary;
	puzzleRushBest?: number;
}

export interface ChessComGame {
	id: string;
	url: string;
	endTime: number;
	timeClass: string;
	timeControl: string;
	whiteUser: string;
	whiteRating: number;
	blackUser: string;
	blackRating: number;
	playerColor: 'w' | 'b';
	playerResult: 'win' | 'loss' | 'draw';
	terminationLabel: string;
	openingName?: string;
	pgn: string;
	accuracy?: number;
}

export interface RawChessComProfileResponse {
	username?: string;
	name?: string;
	avatar?: string;
	title?: string;
	country?: string;
	url?: string;
}

interface RawStatBlock {
	last?: { rating?: number };
	best?: { rating?: number };
	record?: { win?: number; loss?: number; draw?: number };
}

export interface RawChessComStatsResponse {
	chess_rapid?: RawStatBlock;
	chess_blitz?: RawStatBlock;
	chess_bullet?: RawStatBlock;
	tactics?: {
		highest?: { rating?: number };
		lowest?: { rating?: number };
		last?: { rating?: number };
	};
	puzzle_rush?: {
		best?: { score?: number };
	};
}

export interface RawChessComGame {
	url?: string;
	pgn?: string;
	eco?: string;
	time_control?: string;
	time_class?: string;
	end_time?: number;
	accuracies?: { white?: number; black?: number };
	white?: { username?: string; rating?: number; result?: string };
	black?: { username?: string; rating?: number; result?: string };
}

export function mapChessComProfile(raw: RawChessComProfileResponse): ChessComProfile | null {
	if (!raw.username) return null;
	const countryCode = raw.country ? raw.country.split('/').filter(Boolean).pop() : undefined;
	return {
		username: raw.username,
		name: raw.name,
		avatar: raw.avatar,
		title: raw.title,
		countryCode: countryCode && countryCode.length <= 4 ? countryCode.toUpperCase() : undefined,
		url: raw.url ?? `https://www.chess.com/member/${encodeURIComponent(raw.username)}`,
	};
}

function mapStatBlock(block?: RawStatBlock): RatingSummary | undefined {
	const rating = block?.last?.rating;
	if (typeof rating !== 'number') return undefined;
	return {
		rating,
		best: block?.best?.rating,
		win: block?.record?.win ?? 0,
		loss: block?.record?.loss ?? 0,
		draw: block?.record?.draw ?? 0,
	};
}

export function mapChessComStats(raw: RawChessComStatsResponse): ChessComStats {
	const tacticsHighest = raw.tactics?.highest?.rating;
	const tacticsCurrent = raw.tactics?.last?.rating;
	const tactics: TacticsSummary | undefined =
		typeof tacticsHighest === 'number' || typeof tacticsCurrent === 'number'
			? { highest: tacticsHighest, current: tacticsCurrent }
			: undefined;

	return {
		rapid: mapStatBlock(raw.chess_rapid),
		blitz: mapStatBlock(raw.chess_blitz),
		bullet: mapStatBlock(raw.chess_bullet),
		tactics,
		puzzleRushBest: raw.puzzle_rush?.best?.score,
	};
}

function classifyChessComResult(result?: string): 'win' | 'loss' | 'draw' {
	if (result === 'win') return 'win';
	if (
		result === 'agreed' ||
		result === 'stalemate' ||
		result === 'repetition' ||
		result === 'insufficient' ||
		result === '50move' ||
		result === 'timevsinsufficient'
	) {
		return 'draw';
	}
	return 'loss';
}

const TERMINATION_LABELS: Record<string, string> = {
	checkmated: 'Jaque mate',
	resigned: 'Por abandono',
	timeout: 'Por tiempo',
	abandoned: 'Partida abandonada',
	agreed: 'Mutuo acuerdo',
	stalemate: 'Ahogado',
	repetition: 'Triple repetición',
	insufficient: 'Material insuficiente',
	'50move': 'Regla de 50 jugadas',
	timevsinsufficient: 'Tiempo vs. material insuficiente',
};

function formatTermination(playerResult: 'win' | 'loss' | 'draw', playerCode?: string, opponentCode?: string): string {
	const reasonCode = playerResult === 'win' ? opponentCode : playerCode;
	if (reasonCode && TERMINATION_LABELS[reasonCode]) {
		return TERMINATION_LABELS[reasonCode];
	}
	if (playerResult === 'win') return 'Victoria';
	if (playerResult === 'draw') return 'Tablas';
	return 'Derrota';
}

function extractOpeningFromEco(eco?: string): string | undefined {
	if (!eco) return undefined;
	const slug = eco.split('/openings/')[1] ?? eco;
	const cleaned = slug
		.split('?')[0]
		.replace(/-\d+\.\.\..*$/, '')
		.replace(/-\d+\..*$/, '')
		.replace(/-/g, ' ')
		.trim();
	return cleaned || undefined;
}

export function mapChessComGames(
	rawGames: readonly RawChessComGame[],
	username: string,
): ChessComGame[] {
	const target = username.trim().toLowerCase();
	const mapped: ChessComGame[] = [];

	for (let i = rawGames.length - 1; i >= 0; i -= 1) {
		const g = rawGames[i];
		if (!g.pgn) continue;
		const whiteUser = g.white?.username ?? 'Blancas';
		const blackUser = g.black?.username ?? 'Negras';
		const isWhite = whiteUser.toLowerCase() === target;
		const playerSide = isWhite ? g.white : g.black;
		const opponentSide = isWhite ? g.black : g.white;
		const playerResult = classifyChessComResult(playerSide?.result);

		mapped.push({
			id: g.url ?? `cc-${g.end_time ?? i}-${i}`,
			url: g.url ?? '',
			endTime: g.end_time ?? 0,
			timeClass: g.time_class ?? 'rapid',
			timeControl: g.time_control ?? '',
			whiteUser,
			whiteRating: g.white?.rating ?? 0,
			blackUser,
			blackRating: g.black?.rating ?? 0,
			playerColor: isWhite ? 'w' : 'b',
			playerResult,
			terminationLabel: formatTermination(playerResult, playerSide?.result, opponentSide?.result),
			openingName: extractOpeningFromEco(g.eco),
			pgn: g.pgn,
			accuracy: isWhite ? g.accuracies?.white : g.accuracies?.black,
		});
	}

	return mapped;
}
