#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Despliegue controlado en VPS: Respaldo -> Migración -> Arranque -> Smoke Test
# ==============================================================================

COMPOSE_FILE="${COMPOSE_FILE:-infra/compose.prod.yml}"
ENV_FILE="${ENV_FILE:-.env.prod}"
FILES=(-f "${COMPOSE_FILE}")

# NETWORK_TOOLS=true agrega el servicio aislado F3-01..F3-04; exige el cortafuegos ya instalado
if [[ "${NETWORK_TOOLS:-false}" == "true" ]]; then
  ./infra/scripts/network-egress-firewall.sh check
  FILES+=(-f infra/compose.network.yml)
fi

echo "[1/5] Validando configuración de Docker Compose..."
docker compose --env-file "${ENV_FILE}" "${FILES[@]}" config -q

echo "[2/5] Levantando PostgreSQL si aún no está activo..."
docker compose --env-file "${ENV_FILE}" "${FILES[@]}" up -d postgres

echo "[3/5] Ejecutando respaldo preventivo previo a migración..."
./infra/scripts/backup.sh || echo "Aviso: Respaldo inicial omitido (base limpia)."

echo "[4/5] Construyendo imágenes, aplicando migraciones antes de tráfico y actualizando servicios..."
docker compose --env-file "${ENV_FILE}" "${FILES[@]}" up -d --build

echo "[5/5] Ejecutando pruebas de humo (smoke tests)..."
./infra/scripts/smoke-test.sh
