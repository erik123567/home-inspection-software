#!/usr/bin/env bash
# Runs a self-hosted PowerSync service against the local Supabase from `pnpm db:start`.
# The mobile app (and tests) connect to http://localhost:8080.
set -euo pipefail
cd "$(dirname "$0")"
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -c "create database powersync_storage" 2>/dev/null || true
docker rm -f his-powersync >/dev/null 2>&1 || true
docker run -d --name his-powersync --network supabase_network_his -p 8080:8080 -v "$PWD":/config \
  -e POWERSYNC_CONFIG_PATH=/config/service.yaml \
  -e PS_DATA_SOURCE_URI=postgresql://postgres:postgres@supabase_db_his:5432/postgres \
  -e PS_STORAGE_URI=postgresql://postgres:postgres@supabase_db_his:5432/powersync_storage \
  -e PS_JWKS_URI=http://supabase_kong_his:8000/auth/v1/.well-known/jwks.json \
  journeyapps/powersync-service:latest start -r unified
echo "PowerSync running on http://localhost:8080 (logs: docker logs -f his-powersync)"
