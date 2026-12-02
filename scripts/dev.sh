#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

trap 'kill 0' EXIT

pnpm --dir "$ROOT_DIR/backend" dev &
pnpm --dir "$ROOT_DIR/web" dev &

wait
