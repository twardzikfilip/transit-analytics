#!/usr/bin/env bash
# On the home computer: adds to the local database transit the vehicle positions of the newest server backup (fetched
# by fetch-backup.sh) that it lacks. Only positions, and the vehicles they need, come over: transit stays its own
# database, with its own timetable, users and settings. Runs after every fetch (transit-backup.service); does nothing
# when the newest backup is already merged.
#
# The backup is loaded into a scratch database, transit_backup, dropped afterwards. Positions are matched by vehicle
# number and time (vehicle ids are each database's own); a vehicle transit hasn't seen is added. Compared are the
# positions from two days before the newest one of the last merged backup on; the first run, or --all, compares them
# all. The continuous aggregates are refreshed over the times that got positions; when that fails (TimescaleDB's own
# refresh may run just then), the times stay in .refresh-due and the next run makes up for it. The backend drops its
# stored day summaries of the days that got positions that night (DaySummaries.check).
#
#   merge-prod-positions.sh               the newest backup, if not merged yet
#   merge-prod-positions.sh --now         the newest backup, again
#   merge-prod-positions.sh --all         the newest backup, every position in it
#   merge-prod-positions.sh <file.dump>   that backup
set -uo pipefail
MIN_FREE_GB=8
TIMESCALEDB=2.31.0
REFRESH_TRIES=6
REFRESH_WAIT=${REFRESH_WAIT:-30} # seconds between tries
SCRATCH=transit_backup
dir=${BACKUP_DIR:-$HOME/backups/server}
cd "$dir" || exit 1
exec 8> .merge-lock; flock -n 8 || exit 0

tell() {
  echo "$1" >&2
  [ "$(cat .merge-told 2> /dev/null)" != "$(date +%F)" ] || return 0
  notify-send -u critical "Transit Analytics positions from the server" "$1" 2> /dev/null && date +%F > .merge-told
}
sql() {
  docker exec -i -e PGOPTIONS='-c client_min_messages=error' transit-postgres \
    psql -U transit -v ON_ERROR_STOP=1 -qAt "$@"
}
line() { tr -s '\n ' '  ' <<< "$1"; } # \copy takes one line
drop_scratch() { sql -d postgres -c "DROP DATABASE IF EXISTS $SCRATCH WITH (FORCE)" > /dev/null 2>&1; }
failed() {
  drop_scratch
  tell "$1. transit has the positions of $(cat .merged 2> /dev/null || echo no backup) and its own"
  exit 1
}

# Refreshes the aggregates over the times in .refresh-due: by themselves they refresh only the last two days. Tried a
# few times, as it can't run while TimescaleDB refreshes the same one (every 10 minutes, for some seconds).
refresh_due() {
  local first last view try
  [ -s .refresh-due ] || return 0
  IFS='|' read -r first last < .refresh-due
  for view in fleet_5min route_delay_hourly; do
    for ((try = 1; ; try++)); do
      sql -d transit -c "CALL refresh_continuous_aggregate('$view', timestamptz '$first' - interval '1 hour',
        timestamptz '$last' + interval '1 hour')" && break
      [ "$try" -lt "$REFRESH_TRIES" ] || failed "Couldn't refresh $view (tried again at the next run)"
      sleep "$REFRESH_WAIT"
    done
  done
  rm -f .refresh-due
  echo "transit: aggregates refreshed from $first to $last"
}

all=false
merged=false
case "${1:-}" in
  '') dump=$(ls -1 transit-*.dump 2> /dev/null | tail -1)
      [ -n "$dump" ] || exit 0
      if [ "$(cat .merged 2> /dev/null)" = "$dump" ]; then
        [ -s .refresh-due ] || exit 0
        merged=true
      fi ;;
  --now|--all) dump=$(ls -1 transit-*.dump 2> /dev/null | tail -1); [ -n "$dump" ] || failed "No backup in $dir"
      [ "$1" = --now ] || all=true ;;
  *) dump=$1 ;;
esac
[ -r "$dump" ] || failed "Can't read $dump"
[ "$(docker inspect -f '{{.State.Running}}' transit-postgres 2> /dev/null)" = true ] ||
  failed "transit-postgres isn't running: $dump not merged"
if [ "$merged" = true ]; then
  refresh_due
  rm -f .merge-told
  exit 0
fi
free=$(df --output=avail -BG /var/lib/docker 2> /dev/null | tail -1 | tr -dc 0-9)
need=$(( $(stat -c %s "$dump") * 8 / 1000000000 )); [ "$need" -ge $MIN_FREE_GB ] || need=$MIN_FREE_GB
[ "${free:-0}" -ge "$need" ] || failed "Only ${free:-0} GB free (needs $need): $dump not merged"

echo "Loading $dump into $SCRATCH"
drop_scratch
sql -d postgres -c "CREATE DATABASE $SCRATCH" || failed "Couldn't create $SCRATCH"
sql -d $SCRATCH -c "CREATE EXTENSION IF NOT EXISTS timescaledb VERSION '$TIMESCALEDB'" \
  -c "SELECT timescaledb_pre_restore()" > /dev/null || failed "Couldn't prepare $SCRATCH"
docker exec -i transit-postgres nice -n 19 pg_restore -U transit -d $SCRATCH --no-owner --no-comments \
  < "$dump" 2> merge.log
errors=$(grep -c 'error:' merge.log)
[ "$errors" -eq 0 ] || failed "$errors errors loading $dump (see $dir/merge.log)"
sql -d $SCRATCH -c "SELECT timescaledb_post_restore()" > /dev/null || failed "Couldn't finish loading $dump"

# The backup must have positions up to about when it was made.
age=$(sql -d $SCRATCH -c "SELECT coalesce(floor(extract(epoch FROM to_timestamp($(stat -c %Y "$dump"))
  - max(observed_at)) / 3600), -1) FROM position_sample") || failed "Couldn't read positions from $dump"
[ "$age" -ge 0 ] && [ "$age" -le 48 ] || failed "$dump has no positions from the two days before it"

since="timestamptz '-infinity'"
if [ "$all" = false ] && [ -s .merged-until ]; then since="timestamptz '$(cat .merged-until)' - interval '2 days'"; fi
until=$(sql -d $SCRATCH -c "SELECT max(observed_at) FROM position_sample")
echo "Merging the positions from $(sql -d $SCRATCH -c "SELECT $since") on"

vehicle_columns="vehicle_number, type, capacity, agency, model, vehicle_class, operating_agency"
sql -d $SCRATCH -c "\copy (SELECT $vehicle_columns FROM vehicle) TO STDOUT" |
  sql -d transit -c "CREATE TEMP TABLE incoming (LIKE vehicle)" -c "ALTER TABLE incoming DROP COLUMN id" \
    -c "\copy incoming ($vehicle_columns) FROM pstdin" \
    -c "INSERT INTO vehicle ($vehicle_columns) SELECT $vehicle_columns FROM incoming
        ON CONFLICT (vehicle_number) DO NOTHING" ||
  failed "Couldn't add the vehicles of $dump"

# Prints how many were added and the times they span, for the continuous aggregates.
added=$(sql -d $SCRATCH -c "$(line "\copy (SELECT v.vehicle_number, p.observed_at, p.fetched_at, p.route_name,
      p.brigade, p.headsign, p.latitude, p.longitude, p.bearing, p.delay_seconds, p.next_stop_name,
      p.next_stop_sequence FROM position_sample p JOIN vehicle v ON v.id = p.vehicle_id
      WHERE p.observed_at >= $since) TO STDOUT")" |
  sql -d transit \
    -c "CREATE TEMP TABLE incoming (LIKE position_sample)" -c "ALTER TABLE incoming DROP COLUMN vehicle_id" \
    -c "ALTER TABLE incoming ADD COLUMN vehicle_number text" \
    -c "$(line "\copy incoming (vehicle_number, observed_at, fetched_at, route_name, brigade, headsign, latitude,
          longitude, bearing, delay_seconds, next_stop_name, next_stop_sequence) FROM pstdin")" \
    -c "WITH have AS MATERIALIZED (
          SELECT vehicle_id, observed_at FROM position_sample WHERE observed_at >= $since),
        added AS (
          INSERT INTO position_sample (vehicle_id, observed_at, fetched_at, route_name, brigade, headsign, latitude,
            longitude, bearing, delay_seconds, next_stop_name, next_stop_sequence)
          SELECT v.id, i.observed_at, i.fetched_at, i.route_name, i.brigade, i.headsign, i.latitude, i.longitude,
            i.bearing, i.delay_seconds, i.next_stop_name, i.next_stop_sequence
          FROM incoming i JOIN vehicle v USING (vehicle_number)
          LEFT JOIN have h ON h.vehicle_id = v.id AND h.observed_at = i.observed_at
          WHERE h.vehicle_id IS NULL
          ON CONFLICT DO NOTHING
          RETURNING observed_at)
        SELECT count(*), coalesce(min(observed_at)::text, '-'), coalesce(max(observed_at)::text, '-') FROM added") ||
  failed "Couldn't merge the positions of $dump"
drop_scratch
IFS='|' read -r count first last <<< "$added"

echo "transit: $count positions added from $dump$([ "$count" -eq 0 ] || echo " ($first to $last)")"

# Noted before anything else can fail, together with times still due from an earlier run.
if [ "$count" -gt 0 ]; then
  if [ -s .refresh-due ]; then
    IFS='|' read -r due_first due_last < .refresh-due
    first=$(printf '%s\n' "$first" "$due_first" | sort | head -1)
    last=$(printf '%s\n' "$last" "$due_last" | sort | tail -1)
  fi
  echo "$first|$last" > .refresh-due
fi
echo "$dump" > .merged
echo "$until" > .merged-until
refresh_due
rm -f .merge-told
