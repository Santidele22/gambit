# Study Bot Analysis & Sparring (`study-bot-analysis`)

Objective: Upgrade "Estudiar" (`StudyStudio`) to analyze games and positions with Stockfish MultiPV, full-game PGN review, interactive bot sparring from any position, and bot-flavored coach commentary.
Branch: `feat/study-bot-analysis` | Delivery: work-unit commits on feature branch | Test runner: `cd /home/aegir/gambit/web && pnpm test --run` + `pnpm build`

## Specs

- **S1 — Revisión automática de partida (PGN Game Review)**
  - User request: `"Revisión automática de partida (detectar errores/blunders y mejores jugadas en todo el PGN)"`
  - Criteria: When a PGN is loaded, user can start/stop an automated Stockfish pass over all plies; computes White/Black accuracy %, counts (`best`, `good`, `inaccuracy`, `mistake`, `blunder`), badges each ply in the move list, and provides quick navigation to the next mistake/blunder.
  - Check: Unit tests for `normalizeScoreFromWhite`, `classifyMoveQuality`, `computeAccuracyPct` + `StudyStudio` integration + `pnpm build`.

- **S2 — Análisis en vivo al mover (Live Eval + Top 3 MultiPV)**
  - User request: `"Análisis en vivo al mover (barra de eval automática + top 3 líneas MultiPV de Stockfish)"`
  - Criteria: Extend `StockfishWorkerEngine` (`uci.ts`) with `analyzePosition(fen, { multiPv, depth, movetimeMs })` and full PV move sequences (`pvMoves`). In `StudyStudio`, a live analysis toggle automatically evaluates the current board position (debounced/cancellable) and displays the eval bar + top 3 MultiPV lines in SAN with clickable preview/arrow.
  - Check: Unit tests for `parseInfoLine` (multi-move `pv`), `analyzePosition` in `chess.test.ts`, and `formatPvSan` in `study.test.ts`.

- **S3 — Jugar / sparring desde la posición actual contra un bot elegible**
  - User request: `"Jugar/sparring desde la posición actual contra un bot elegible (para probar variantes)"`
  - Criteria: User can select any rival from `RIVALS` and toggle sparring mode from the current position (choosing White, Black, or current turn). Human moves trigger the selected bot's `computeMove` reply on the board, with undo and "Volver a la partida" to restore the PGN position.
  - Check: Manual/typecheck + `pnpm build` + clean state isolation between PGN navigation and sparring variation moves.

- **S4 — Comentarios tipo coach del bot sobre la jugada**
  - User request: `"Comentarios tipo coach del bot sobre la jugada (explicando por qué es buena o mala)"`
  - Criteria: `buildBotCoachNote` generates Spanish explanations grounded in concrete `chess.js` + Stockfish facts (mate missed/found, material drop, checks, hanging pieces, center/castling, best move in SAN) flavored by the selected `ChessRival`. Displayed in a dedicated Coach card in `StudyStudio`.
  - Check: Unit tests in `study.test.ts` covering blunder/mate/good move coach explanations.

## Tasks

- **T1** (`S2`) — Route: inline | Status: `done` | `chess.test.ts` (23/23 pass). Extended `uci.ts` (`pvMoves`, `runSearch`, `analyzePosition`).
- **T2** (`S1`, `S4`) — Route: inline | Status: `done` | `study.test.ts` (28/28 pass). Created `web/src/features/study/analysis.ts` (`normalizeScoreFromWhite`, `classifyMoveQuality`, `computeAccuracyPct`, `formatPvSan`, `buildBotCoachNote`).
- **T3** (`S1`, `S2`, `S3`, `S4`) — Route: inline | Status: `done` | `StudyStudio.tsx` updated with Bot/Coach selector, Live MultiPV panel, PGN Game Review, Sparring mode, and Coach card. `pnpm test --run` (28/28 pass) + `pnpm build` pass.

## Log

- **L1** (2026-12-02): User request: `"Sigamos con la parte de \"estudiar\" y vamos a mejorarlo para analizar junto con algun bot las partidas o las posiciones"`. Selected all 4 capabilities via `ask_question`: full-game PGN review, live MultiPV eval, sparring vs selectable bot, and bot coach explanations.
- **L2** (2026-12-02): Baseline `web` tests pass (22/22). Created branch `feat/study-bot-analysis`. Starting T1.
- **L3** (2026-12-02): Completed T1 (`6d848fc`), T2 (`5db044d`), and T3 (`StudyStudio.tsx`). All 28 Vitest unit tests and Astro Cloudflare production build pass.
