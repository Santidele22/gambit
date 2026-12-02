export interface Sm2State {
	easeFactor: number;
	intervalDays: number;
	reps: number;
}

export interface Sm2Result extends Sm2State {
	nextReviewAt: string;
}

/**
 * Standard SM-2 spaced repetition update.
 * `quality`: 0..5 (0-2 = forgot/reset, 3 = hard, 4 = good, 5 = easy).
 */
export function computeNextSm2Review(
	state: Sm2State,
	quality: number,
	now: Date = new Date(),
): Sm2Result {
	const q = Math.max(0, Math.min(5, Math.round(quality)));
	let { easeFactor, intervalDays, reps } = state;

	if (q < 3) {
		reps = 0;
		intervalDays = 1;
	} else {
		if (reps === 0) {
			intervalDays = 1;
		} else if (reps === 1) {
			intervalDays = 3;
		} else {
			intervalDays = Math.max(1, Math.round(intervalDays * easeFactor));
		}
		reps += 1;
	}

	easeFactor = Math.max(
		1.3,
		Number((easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2)),
	);

	const next = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);
	return {
		easeFactor,
		intervalDays,
		reps,
		nextReviewAt: next.toISOString(),
	};
}
