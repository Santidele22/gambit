import type { Component } from 'solid-js';

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PieceColor = 'w' | 'b';

interface ChessPieceProps {
	type: PieceType;
	color: PieceColor;
	class?: string;
}

/**
 * Renders the open-source Lichess Maestro SVG chess piece from `/chess/pieces/maestro/`.
 * `draggable={false}` and `pointer-events-none` ensure drag-and-drop stays
 * owned by the parent square button.
 */
export const ChessPiece: Component<ChessPieceProps> = (props) => {
	const src = () =>
		`/chess/pieces/maestro/${props.color}${props.type.toUpperCase()}.svg`;

	return (
		<img
			src={src()}
			alt=""
			aria-hidden="true"
			draggable={false}
			decoding="async"
			class={
				props.class ??
				'pointer-events-none size-[88%] select-none drop-shadow-[0_3px_2.5px_rgba(16,12,8,0.38)]'
			}
		/>
	);
};

interface ChessSilhouetteProps {
	type: PieceType;
	class?: string;
}

/**
 * Monochrome `currentColor` SVG chess piece silhouettes for the MK rival
 * selector cards, fighter backdrops, and in-game portrait (replaces OS
 * Unicode chess glyphs which render inconsistently across platforms).
 */
export const ChessSilhouette: Component<ChessSilhouetteProps> = (props) => {
	return (
		<svg viewBox="0 0 100 140" aria-hidden="true" class={props.class ?? 'size-12 select-none'}>
			<g fill="currentColor">
				{props.type === 'p' && (
					<>
						<circle cx="50" cy="28" r="15" />
						<rect x="36" y="46" width="28" height="9" rx="4.5" />
						<path d="M41 55 L34 113 H66 L59 55 Z" />
						<rect x="22" y="113" width="56" height="14" rx="5" />
					</>
				)}
				{props.type === 'r' && (
					<>
						<path d="M26 22 H37 V32 H44 V22 H56 V32 H63 V22 H74 V44 L67 51 H33 L26 44 Z" />
						<path d="M35 51 L31 113 H69 L65 51 Z" />
						<rect x="21" y="113" width="58" height="14" rx="5" />
					</>
				)}
				{props.type === 'n' && (
					<>
						<path d="M34 113 C34 86 44 74 48 64 C40 65 32 70 26 70 C21 70 19 64 23 58 C29 48 39 36 46 27 L48 16 L58 24 C73 30 79 49 77 73 C76 89 72 103 69 113 Z" />
						<rect x="21" y="113" width="58" height="14" rx="5" />
					</>
				)}
				{props.type === 'b' && (
					<>
						<circle cx="50" cy="18" r="7" />
						<path d="M50 27 C34 38 30 58 37 74 H63 C70 58 66 38 50 27 Z M47 41 H53 V51 H61 V57 H53 V65 H47 V57 H39 V51 H47 Z" fill-rule="evenodd" />
						<rect x="33" y="75" width="34" height="8" rx="4" />
						<path d="M39 83 L33 113 H67 L61 83 Z" />
						<rect x="21" y="113" width="58" height="14" rx="5" />
					</>
				)}
				{props.type === 'q' && (
					<>
						<circle cx="20" cy="34" r="6" />
						<circle cx="35" cy="24" r="6" />
						<circle cx="50" cy="19" r="6.5" />
						<circle cx="65" cy="24" r="6" />
						<circle cx="80" cy="34" r="6" />
						<path d="M23 41 L35 66 L36 32 L46 64 L50 28 L54 64 L64 32 L65 66 L77 41 L70 78 H30 Z" />
						<rect x="30" y="78" width="40" height="8" rx="4" />
						<path d="M36 86 L31 113 H69 L64 86 Z" />
						<rect x="21" y="113" width="58" height="14" rx="5" />
					</>
				)}
				{props.type === 'k' && (
					<>
						<rect x="46" y="10" width="8" height="24" rx="2" />
						<rect x="38" y="17" width="24" height="8" rx="2" />
						<path d="M50 38 C32 36 22 49 27 66 C30 74 35 78 36 82 H64 C65 78 70 74 73 66 C78 49 68 36 50 38 Z" />
						<rect x="32" y="82" width="36" height="8" rx="4" />
						<path d="M37 90 L32 113 H68 L63 90 Z" />
						<rect x="21" y="113" width="58" height="14" rx="5" />
					</>
				)}
			</g>
		</svg>
	);
};
