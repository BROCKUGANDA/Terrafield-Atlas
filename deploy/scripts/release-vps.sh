#!/bin/sh
# Release a pre-built terrafield-atlas image on this host.
# Topology: /opt/terrafield-atlas compose stack behind Coolify Traefik.
# Usage: release-vps.sh IMAGE_TAG_VALUE (image terrafield-atlas:TAG must exist locally)
# Steps: tenant env, DB backup, migrate, recreate app services, readiness gate.
# On failure after migrate: restore DB backup and previous image, exit 1.
set -eu
TAG=${1:?usage: release-vps.sh IMAGE_TAG_VALUE}
APP_DIR=${APP_DIR:-/opt/terrafield-atlas}
cd "$APP_DIR"
COMPOSE_FILES=${COMPOSE_FILES:--f compose.yaml -f compose.enterprise.yml -f compose.vps.yml}
export COMPOSE_FILES
BACKUP_DIR=${BACKUP_DIR:-$APP_DIR/backups}
export BACKUP_DIR
[ -f .env ] || { echo "deployment .env is required" >&2; exit 2; }
docker image inspect "terrafield-atlas:$TAG" >/dev/null || { echo "image terrafield-atlas:$TAG not found locally" >&2; exit 2; }

# Tenant env (same contract as deploy/scripts/release.sh)
umask 077
TENANT_TMP="$(mktemp .env.tenant.XXXXXX)"
trap 'rm -f "$TENANT_TMP"' EXIT HUP INT TERM
if [ "$(grep -c '^DATABASE_URL=' .env)" -eq 0 ]; then
  # Prod compose derives DATABASE_URL from POSTGRES_* variables; materialize
  # the resolved value so the tenant-env contract below has an explicit line.
  derived_url=$(docker compose $COMPOSE_FILES config web 2>/dev/null | sed -n 's/^ *DATABASE_URL: //p' | head -n 1)
  [ -n "$derived_url" ] || { echo 'deployment .env must contain exactly one DATABASE_URL' >&2; exit 2; }
  printf '\nDATABASE_URL=%s\n' "$derived_url" >> .env
fi
[ "$(grep -c '^DATABASE_URL=' .env)" -eq 1 ] || { echo 'deployment .env must contain exactly one DATABASE_URL' >&2; exit 2; }
awk '{ if ($0 ~ /^TENANT_DATABASE_URL=/) next; if ($0 ~ /^DATABASE_URL=/) { v = substr($0, 14); sep = index(v, "?") ? "&" : "?"; print "TENANT_DATABASE_URL=" v sep "options=-c%20role%3Dterrafield_app" } else print }' .env > "$TENANT_TMP"
grep -q '^TENANT_DATABASE_URL=.*options=-c%20role%3Dterrafield_app' "$TENANT_TMP" || { echo 'tenant database URL generation failed' >&2; exit 2; }
mv "$TENANT_TMP" .env.tenant
trap - EXIT HUP INT TERM

BACKUP="$(./deploy/scripts/backup.sh)"
echo "pre-release backup: $BACKUP"
PREV_IMAGE_ID="$(docker inspect --format '{{.Image}}' terrafield-atlas-web-1 2>/dev/null || true)"
PREV_TAG="$(grep -oE '^IMAGE_TAG=.*' .env | cut -d= -f2- || true)"
[ -n "$PREV_TAG" ] || PREV_TAG=latest

rollback() {
  echo "release failed; restoring database backup and previous image ($PREV_TAG)" >&2
  docker compose $COMPOSE_FILES stop web web-secondary worker scheduler outbox >/dev/null 2>&1 || true
  cat "$BACKUP" | docker compose $COMPOSE_FILES exec -T postgres pg_restore \
    -U "${POSTGRES_USER:-postgres}" -d "${POSTGRES_DB:-terrafield}" --clean --if-exists --no-owner --exit-on-error >/dev/null
  if [ -n "$PREV_IMAGE_ID" ]; then
    docker tag "$PREV_IMAGE_ID" terrafield-atlas:rollback
    IMAGE_TAG=rollback docker compose $COMPOSE_FILES up -d web web-secondary worker scheduler outbox >/dev/null
  else
    IMAGE_TAG="$PREV_TAG" docker compose $COMPOSE_FILES up -d web web-secondary worker scheduler outbox >/dev/null
  fi
  exit 1
}

echo "migrating (image terrafield-atlas:$TAG)"
IMAGE_TAG="$TAG" docker compose $COMPOSE_FILES run --rm migrate || rollback

echo "recreating app services on terrafield-atlas:$TAG"
IMAGE_TAG="$TAG" docker compose $COMPOSE_FILES up -d web web-secondary worker scheduler outbox || rollback

READY=0
for attempt in $(seq 1 60); do
  if docker compose $COMPOSE_FILES exec -T web bun -e "const r = await fetch('http://localhost:3000/api/v1/readyz'); process.exit(r.ok ? 0 : 1)" >/dev/null 2>&1; then
    READY=1
    echo "readiness attempt $attempt ok"
    break
  fi
  sleep 5
done

[ "$READY" -eq 1 ] || rollback

# Persist the running tag so later manual compose invocations do not silently
# revert to an older image pinned in .env.
cp .env ".env.bak.$(date -u +%Y%m%dT%H%M%SZ)"
if grep -q '^IMAGE_TAG=' .env; then
  sed -i "s|^IMAGE_TAG=.*|IMAGE_TAG=$TAG|" .env
else
  echo "IMAGE_TAG=$TAG" >> .env
fi
docker tag "terrafield-atlas:$TAG" terrafield-atlas:latest
echo "release terrafield-atlas:$TAG is ready"