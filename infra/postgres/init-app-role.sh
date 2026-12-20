#!/usr/bin/env sh
set -eu

# Harden PostgreSQL default privileges: revoke arbitrary PUBLIC schema creation
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
  REVOKE CREATE ON SCHEMA public FROM PUBLIC;
  ALTER ROLE "$POSTGRES_USER" NOSUPERUSER NOCREATEDB NOCREATEROLE;
  GRANT USAGE, CREATE ON SCHEMA public TO "$POSTGRES_USER";
EOSQL
