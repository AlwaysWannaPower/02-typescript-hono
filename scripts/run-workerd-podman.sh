#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

bun run build

IMAGE="${WORKERD_IMAGE:-docker.io/cloudflare/workerd:latest}"
PORT="${PORT:-8787}"

if ! command -v podman >/dev/null 2>&1; then
  echo "Podman is not installed." >&2
  exit 1
fi

echo "Starting workerd from $IMAGE on http://localhost:$PORT"
exec podman run --rm \
  -p "$PORT:8787" \
  -v "$ROOT/workerd:/app:ro" \
  "$IMAGE"
