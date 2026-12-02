import type { Square } from 'chess.js';

export type AnnotationColor = 'aka' | 'amber' | 'green' | 'blue';

export interface BoardArrow {
	from: Square;
	to: Square;
	color: AnnotationColor;
}

export interface SquareMark {
	square: Square;
	color: AnnotationColor;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export function toggleArrow(
	arrows: readonly BoardArrow[],
	from: Square,
	to: Square,
	color: AnnotationColor = 'amber',
): BoardArrow[] {
	if (from === to) return [...arrows];
	const existingIdx = arrows.findIndex((a) => a.from === from && a.to === to);
	if (existingIdx >= 0) {
		const existing = arrows[existingIdx];
		// Same endpoints + same color removes the arrow; different color replaces its color.
		if (existing.color === color) {
			return arrows.filter((_, i) => i !== existingIdx);
		}
		return arrows.map((a, i) => (i === existingIdx ? { from, to, color } : a));
	}
	return [...arrows, { from, to, color }];
}

export function toggleSquareMark(
	marks: readonly SquareMark[],
	square: Square,
	color: AnnotationColor = 'aka',
): SquareMark[] {
	const existingIdx = marks.findIndex((m) => m.square === square);
	if (existingIdx >= 0) {
		const existing = marks[existingIdx];
		if (existing.color === color) {
			return marks.filter((_, i) => i !== existingIdx);
		}
		return marks.map((m, i) => (i === existingIdx ? { square, color } : m));
	}
	return [...marks, { square, color }];
}

/**
 * Maps a chess square to the center point in an 800x800 SVG overlay
 * (each square is 100x100 units), respecting board flip orientation.
 */
export function squareToCenter(square: Square, flipped: boolean): { x: number; y: number } {
	const fileIdx = FILES.indexOf(square[0] as (typeof FILES)[number]);
	const rankIdx = RANKS.indexOf(square[1] as (typeof RANKS)[number]);
	const col = flipped ? 7 - fileIdx : fileIdx;
	const row = flipped ? 7 - rankIdx : rankIdx;
	return {
		x: col * 100 + 50,
		y: row * 100 + 50,
	};
}

export interface ArrowGeometry {
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	headPoints: string;
}

/**
 * Computes shaft endpoints and arrowhead polygon in 800x800 SVG space.
 * Starts slightly off-center from the origin square and stops before the
 * arrowhead base so the shaft never bleeds past the triangle tip.
 */
export function computeArrowGeometry(
	from: Square,
	to: Square,
	flipped: boolean,
): ArrowGeometry | null {
	if (from === to) return null;
	const start = squareToCenter(from, flipped);
	const end = squareToCenter(to, flipped);
	const dx = end.x - start.x;
	const dy = end.y - start.y;
	const len = Math.hypot(dx, dy);
	if (len === 0) return null;

	const ux = dx / len;
	const uy = dy / len;
	const px = -uy;
	const py = ux;

	const startOffset = 18;
	const headLength = 34;
	const headHalfWidth = 22;
	const tipInset = 10;

	const tipX = end.x - ux * tipInset;
	const tipY = end.y - uy * tipInset;
	const baseX = tipX - ux * headLength;
	const baseY = tipY - uy * headLength;

	const leftX = baseX + px * headHalfWidth;
	const leftY = baseY + py * headHalfWidth;
	const rightX = baseX - px * headHalfWidth;
	const rightY = baseY - py * headHalfWidth;

	return {
		x1: Math.round((start.x + ux * startOffset) * 10) / 10,
		y1: Math.round((start.y + uy * startOffset) * 10) / 10,
		x2: Math.round(baseX * 10) / 10,
		y2: Math.round(baseY * 10) / 10,
		headPoints: `${tipX.toFixed(1)},${tipY.toFixed(1)} ${leftX.toFixed(1)},${leftY.toFixed(1)} ${rightX.toFixed(1)},${rightY.toFixed(1)}`,
	};
}

export const ANNOTATION_FILLS: Record<AnnotationColor, { arrow: string; square: string }> = {
	amber: { arrow: 'rgba(235, 168, 42, 0.84)', square: 'rgba(235, 168, 42, 0.44)' },
	aka: { arrow: 'rgba(217, 84, 72, 0.84)', square: 'rgba(217, 84, 72, 0.48)' },
	green: { arrow: 'rgba(84, 168, 104, 0.84)', square: 'rgba(84, 168, 104, 0.44)' },
	blue: { arrow: 'rgba(72, 146, 217, 0.84)', square: 'rgba(72, 146, 217, 0.44)' },
};
