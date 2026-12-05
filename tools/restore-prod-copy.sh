#!/usr/bin/env bash
# On the home computer: loads the newest server backup (fetched by fetch-backup.sh) into the database transit_prod of
# the local transit-postgres, a copy to run the backend on (`./gradlew bootRunProd`). The local database transit,
# where the local recorder stores, is never touched. Runs after every fetch (transit-backup.service); does nothing
# when the newest backup is already in. The copy is loaded into transit_prod_new and swapped in only when it is
# whole, so a failure leaves the last good copy.
#
#   restore-prod-copy.sh                 the newest backup, if not loaded yet
#   restore-prod-copy.sh --now           the newest backup, again
#   restore-prod-copy.sh <file.dump>     that backup
set -uo pipefail
MIN_FREE_GB=8
TIMESCALEDB=2.31.0
dir=${BACKUP_DIR:-$HOME/backups/server}
cd "$dir" || exit 1
exec 8> .restore-lock; flock -n 8 || exit 0

tell() {
  echo "$1" >&2
  [ "$(cat .restore-told 2> /dev/null)" != "$(date +%F)" ] || return 0
  notify-send -u critical "Transit Analytics production copy" "$1" 2> /dev/null && date +%F > .restore-told
}
sql() {
  docker exec -i -e PGOPTIONS='-c client_min_messages=error' transit-postgres \
    psql -U transit -v ON_ERROR_STOP=1 -qAt "$@"
}
failed() {
  sql -d postgres -c "DROP DATABASE IF EXISTS transit_prod_new WITH (FORCE)" > /dev/null 2>&1
  tell "$1. transit_prod keeps the copy of $(cat .restored 2> /dev/null || echo nothing)"
  exit 1
}

case "${1:-}" in
  '') dump=$(ls -1 transit-*.dump 2> /dev/null | tail -1)
      [ -n "$dump" ] || exit 0
      [ "$(cat .restored 2> /dev/null)" != "$dump" ] || exit 0 ;;
  --now) dump=$(ls -1 transit-*.dump 2> /dev/null | tail -1); [ -n "$dump" ] || failed "No backup in $dir" ;;
  *) dump=$1 ;;
esac
[ -r "$dump" ] || failed "Can't read $dump"
[ "$(docker inspect -f '{{.State.Running}}' transit-postgres 2> /dev/null)" = true ] ||
  failed "transit-postgres isn't running: $dump not loaded"
free=$(df --output=avail -BG /var/lib/docker 2> /dev/null | tail -1 | tr -dc 0-9)
need=$(( $(stat -c %s "$dump") * 8 / 1000000000 )); [ "$need" -ge $MIN_FREE_GB ] || need=$MIN_FREE_GB
[ "${free:-0}" -ge "$need" ] || failed "Only ${free:-0} GB free (needs $need): $dump not loaded"

echo "Loading $dump into transit_prod_new"
sql -d postgres -c "DROP DATABASE IF EXISTS transit_prod_new WITH (FORCE)" -c "CREATE DATABASE transit_prod_new" ||
  failed "Couldn't create transit_prod_new"
sql -d transit_prod_new -c "CREATE EXTENSION IF NOT EXISTS timescaledb VERSION '$TIMESCALEDB'" \
  -c "SELECT timescaledb_pre_restore()" > /dev/null || failed "Couldn't prepare transit_prod_new"
docker exec -i transit-postgres nice -n 19 pg_restore -U transit -d transit_prod_new --no-owner --no-comments \
  < "$dump" 2> restore.log
errors=$(grep -c 'error:' restore.log)
[ "$errors" -eq 0 ] || failed "$errors errors loading $dump (see $dir/restore.log)"
sql -d transit_prod_new -c "SELECT timescaledb_post_restore()" -c "ANALYZE" > /dev/null ||
  failed "Couldn't finish loading $dump"

# The server's passwords for admin and guest stay there: the copy gets the local ones (admin/admin, guest/guest).
sql -d transit_prod_new -c "UPDATE app_user SET password_hash = crypt(username, gen_salt('bf', 10))
  WHERE username IN ('admin', 'guest')" > /dev/null || failed "Couldn't set the local passwords"

# The copy must have positions up to about when the dump was made.
age=$(sql -d transit_prod_new -c "SELECT coalesce(floor(extract(epoch FROM to_timestamp($(stat -c %Y "$dump"))
  - max(observed_at)) / 3600), -1) FROM position_sample") || failed "Couldn't read positions from $dump"
[ "$age" -ge 0 ] && [ "$age" -le 48 ] || failed "$dump has no positions from the two days before it"

sql -d postgres -c "DROP DATABASE IF EXISTS transit_prod WITH (FORCE)" \
  -c "ALTER DATABASE transit_prod_new RENAME TO transit_prod" || failed "Couldn't swap in the new copy"
echo "$dump" > .restored
rm -f .restore-told
echo "transit_prod: $dump ($(sql -d postgres -c "SELECT pg_size_pretty(pg_database_size('transit_prod'))"))"
