# Gambit

Taller personal de estudio y práctica de ajedrez con **Stockfish 19 WASM**, autopsia de partidas de Chess.com y repetición espaciada (cicatrices kintsugi).

## Estructura

- `web/` — Frontend en Astro + SolidJS + Tailwind v4 (Cloudflare Workers). Corre Stockfish 19 WASM 100% en el navegador.
- `backend/` — API en NestJS + TypeORM (Neon Postgres + Auth, Render).
- `scripts/dev.sh` — Levanta `backend` y `web` en paralelo para desarrollo local.

## Desarrollo local

```bash
./scripts/dev.sh
```

O por separado:

```bash
pnpm --dir web dev      # http://localhost:4321
pnpm --dir backend dev  # http://localhost:3000
```

## Tests y build

```bash
pnpm --dir web test && pnpm --dir web astro check && pnpm --dir web build
pnpm --dir backend test && pnpm --dir backend build
```

## Checklist de deploy (producción)

- **GitHub**: `Santidele22/gambit` (`main`)
- **Base de datos y Auth**: Neon Postgres + Neon Auth (Issue #2)
- **Backend API**: Render (`rootDir: backend`) (Issue #8)
- **Frontend**: Cloudflare Workers Builds (`root_directory: /web`, build `pnpm build`, deploy `pnpm exec wrangler deploy`)
