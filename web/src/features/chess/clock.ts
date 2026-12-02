export type TimeControlId = 'untimed' | '10+0' | '5+3' | '3+2';

export interface TimeControl {
	id: TimeControlId;
	label: string;
	shortLabel: string;
	initialSeconds: number | null;
	incrementSeconds: number;
}

export const TIME_CONTROLS: readonly TimeControl[] = [
	{ id: 'untimed', label: 'Sin reloj', shortLabel: 'sin reloj', initialSeconds: null, incrementSeconds: 0 },
	{ id: '10+0', label: '10 min', shortLabel: '10 min', initialSeconds: 600, incrementSeconds: 0 },
	{ id: '5+3', label: '5+3', shortLabel: '5+3', initialSeconds: 300, incrementSeconds: 3 },
	{ id: '3+2', label: '3+2', shortLabel: '3+2', initialSeconds: 180, incrementSeconds: 2 },
];

export const DEFAULT_TIME_CONTROL_ID: TimeControlId = '10+0';

export function getTimeControlById(id: TimeControlId): TimeControl {
	return TIME_CONTROLS.find((tc) => tc.id === id) ?? TIME_CONTROLS[1];
}

export function formatClockMs(ms: number | null): string {
	if (ms === null) return '∞';
	const clamped = Math.max(0, Math.ceil(ms / 1000));
	const minutes = Math.floor(clamped / 60);
	const seconds = clamped % 60;
	return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatMoveDurationMs(ms: number): string {
	const totalSeconds = Math.max(1, Math.round(ms / 1000));
	const minutes = Math.floor(totalSeconds / 60);
	const seconds = totalSeconds % 60;
	return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Converts a Stockfish centipawn evaluation (from White's perspective) into a
 * 0..100 percentage height for the vertical eval bar.
 */
export function evalToWhitePercent(whiteScoreCp: number | null, whiteMateIn: number | null): number {
	if (whiteMateIn !== null) {
		return whiteMateIn >= 0 ? 95 : 5;
	}
	if (whiteScoreCp === null) return 50;
	// Smooth sigmoid curve: +400cp ≈ 85%, -400cp ≈ 15%.
	const clamped = Math.max(-1200, Math.min(1200, whiteScoreCp));
	const pct = 50 + 45 * Math.tanh(clamped / 450);
	return Math.round(Math.max(5, Math.min(95, pct)));
}
