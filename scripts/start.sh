#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
if ! docker info >/dev/null 2>&1; then
  echo 'Start Docker Desktop (macOS/Windows) or Docker Engine (Linux), then run this script again.' >&2
  exit 1
fi
docker compose up -d --build
echo 'Open http://localhost:8080'
echo 'Initial email: admin@localhost'
echo 'Retrieve initial password: docker compose exec api cat /data/secrets/bootstrap-password'
