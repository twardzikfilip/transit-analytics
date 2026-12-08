#!/usr/bin/env bash
# Opens an SSH tunnel from localhost:5433 to the server's database (transit-postgres, in Docker there, reachable only
# on the server) and prints its password, for `./gradlew bootRun -Pdb=prod`. Reuses a tunnel already open. Needs the
# SSH host `transit` (~/.ssh/config; another with TRANSIT_SSH) with its key in the agent (ssh-add): Gradle has no
# terminal to type a passphrase in.
#
#   prod-db-tunnel.sh          open the tunnel if needed, print the password
#   prod-db-tunnel.sh --close  close the tunnel
set -euo pipefail
host=${TRANSIT_SSH:-transit}
port=${TRANSIT_DB_PORT:-5433}
control=${XDG_RUNTIME_DIR:-/tmp}/transit-prod-db-$port

if [ "${1:-}" = --close ]; then
  ssh -S "$control" -O exit "$host" 2> /dev/null || true
  exit 0
fi

# The container's address on the server's Docker network, and the password from the server's .env.
answer=$(ssh -o BatchMode=yes "$host" 'docker inspect -f "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}" transit-postgres \
  | cut -d" " -f1; grep "^DB_PASSWORD=" ~/transit-analytics/.env | cut -d= -f2-') ||
  { echo "Couldn't reach $host (is its key loaded? ssh-add)" >&2; exit 1; }
ip=$(sed -n 1p <<< "$answer")
password=$(sed -n 2p <<< "$answer")
[ -n "$ip" ] && [ -n "$password" ] || { echo "No transit-postgres or DB_PASSWORD on $host" >&2; exit 1; }

if ! ssh -S "$control" -O check "$host" 2> /dev/null; then
  ssh -f -N -M -S "$control" -o BatchMode=yes -o ExitOnForwardFailure=yes -L "127.0.0.1:$port:$ip:5432" "$host" ||
    { echo "Couldn't open the tunnel on port $port" >&2; exit 1; }
fi
echo "$password"
