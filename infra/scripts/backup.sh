#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Respaldo automatizable de PostgreSQL (metadatos operativos) y activos de marca
# ==============================================================================

COMPOSE_FILE="${COMPOSE_FILE:-infra/compose.prod.yml}"
ENV_FILE="${ENV_FILE:-.env.prod}"
BACKUP_ROOT="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET_DIR="${BACKUP_ROOT}/${TIMESTAMP}"

mkdir -p "${TARGET_DIR}"

echo "[1/3] Exportando base de datos PostgreSQL mediante pg_dump..."
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner --no-privileges' \
  > "${TARGET_DIR}/postgres_meta.dump"

echo "[2/3] Empaquetando configuración pública e identidad comercial..."
tar -czf "${TARGET_DIR}/branding_config.tar.gz" \
  apps/web/public/config/brand.json \
  apps/web/public/branding

sha256sum "${TARGET_DIR}/postgres_meta.dump" "${TARGET_DIR}/branding_config.tar.gz" > "${TARGET_DIR}/SHA256SUMS"

echo "[3/3] Aplicando política de retención (${RETENTION_DAYS} días)..."
find "${BACKUP_ROOT}" -mindepth 1 -maxdepth 1 -type d -mtime "+${RETENTION_DAYS}" -exec rm -rf {} +

echo "Respaldo completado en ${TARGET_DIR}. Cifre y replique fuera del VPS."
