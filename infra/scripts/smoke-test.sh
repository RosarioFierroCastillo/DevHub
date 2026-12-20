#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://127.0.0.1}"

echo "Verificando /health/live..."
curl -fsS "${BASE_URL}/health/live" | grep -q '"status":"live"'

echo "Verificando /health/ready..."
curl -fsS "${BASE_URL}/health/ready" | grep -q '"status":"ready"'

echo "Verificando /api/v1/tools..."
curl -fsS "${BASE_URL}/api/v1/tools" | grep -q '"maxEnabledPhase":1'

echo "Verificando /config/brand.json..."
curl -fsS "${BASE_URL}/config/brand.json" | grep -q '"schemaVersion"'

echo "Smoke tests aprobados correctamente."
