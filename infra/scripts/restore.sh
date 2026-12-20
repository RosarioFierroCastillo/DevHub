#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Restauración verificada de PostgreSQL y configuración de marca
# Uso: ./infra/scripts/restore.sh ./backups/20261219T000000Z
# ==============================================================================

if [[ $# -lt 1 ]]; then
  echo "Uso: $0 <directorio_respaldo>" >&2
  exit 1
fi

SOURCE_DIR="$1"
COMPOSE_FILE="${COMPOSE_FILE:-infra/compose.prod.yml}"
ENV_FILE="${ENV_FILE:-.env.prod}"

if [[ ! -f "${SOURCE_DIR}/SHA256SUMS" ]]; then
  echo "Error: No se encontró SHA256SUMS en ${SOURCE_DIR}" >&2
  exit 1
fi

echo "[1/3] Verificando integridad criptográfica del respaldo..."
(cd "${SOURCE_DIR}" && sha256sum -c SHA256SUMS)

echo "[2/3] Restaurando base de datos PostgreSQL..."
cat "${SOURCE_DIR}/postgres_meta.dump" | docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" exec -T postgres \
  sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --no-privileges'

echo "[3/3] Restaurando activos de marca..."
tar -xzf "${SOURCE_DIR}/branding_config.tar.gz" -C .

echo "Restauración finalizada correctamente."
