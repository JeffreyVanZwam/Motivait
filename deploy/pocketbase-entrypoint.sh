#!/bin/sh
set -eu

if [ -z "${POCKETBASE_ADMIN_EMAIL:-}" ] || [ -z "${POCKETBASE_ADMIN_PASSWORD:-}" ]; then
  echo "POCKETBASE_ADMIN_EMAIL en POCKETBASE_ADMIN_PASSWORD zijn verplicht." >&2
  exit 1
fi

case "$POCKETBASE_ADMIN_EMAIL" in
  *@*) ;;
  *)
    echo "POCKETBASE_ADMIN_EMAIL moet een e-mailadres zijn." >&2
    exit 1
    ;;
esac

if [ "${#POCKETBASE_ADMIN_PASSWORD}" -lt 10 ]; then
  echo "POCKETBASE_ADMIN_PASSWORD moet minstens 10 tekens zijn." >&2
  exit 1
fi

if [ "$POCKETBASE_ADMIN_PASSWORD" = "motivait-local-admin" ]; then
  echo "POCKETBASE_ADMIN_PASSWORD is nog het lokale voorbeeld. Kies een eigen wachtwoord." >&2
  exit 1
fi

mkdir -p /pb_data
pocketbase superuser upsert "$POCKETBASE_ADMIN_EMAIL" "$POCKETBASE_ADMIN_PASSWORD" --dir=/pb_data
exec pocketbase serve --http=0.0.0.0:8090 --dir=/pb_data --migrationsDir=/pb_migrations --automigrate=false
