export interface RatingSummary {
	rating: number;
	best?: number;
	win: number;
	loss: number;
	draw: number;
}

export interface ChessComStats {
	rapid?: RatingSummary;
	blitz?: RatingSummary;
	bullet?: RatingSummary;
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
	pgn: string;
	accuracy?: number;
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
}

export interface RawChessComGame {
	url?: string;
	pgn?: string;
	time_control?: string;
	time_class?: string;
	end_time?: number;
	accuracies?: { white?: number; black?: number };
	white?: { username?: string; rating?: number; result?: string };
	black?: { username?: string; rating?: number; result?: string };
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
	return {
		rapid: mapStatBlock(raw.chess_rapid),
		blitz: mapStatBlock(raw.chess_blitz),
		bullet: mapStatBlock(raw.chess_bullet),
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
			playerResult: classifyChessComResult(playerSide?.result),
			pgn: g.pgn,
			accuracy: isWhite ? g.accuracies?.white : g.accuracies?.black,
		});
	}

	return mapped;
}
