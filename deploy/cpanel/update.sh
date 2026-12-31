#!/usr/bin/env bash
# Cron runs this every 5 minutes: takes the newest package, updates the database, restarts.
# If the new version does not work, it goes back to the one before. Never touches .env or uploads.
set -uo pipefail
. "$(dirname "$0")/lib.sh"
main() {
  exec 9>tmp/update.lock
  flock -n 9 || exit 0
  [ -f .env ] || exit 0
  git fetch -q --depth 1 origin deploy 2>>logs/update.log || exit 0 # no network now: next time
  local old new was_ok=0
  old=$(git rev-parse HEAD)
  new=$(git rev-parse FETCH_HEAD)
  [ "$old" != "$new" ] || exit 0
  [ "$new" != "$(cat .failed-version 2>/dev/null)" ] || exit 0

  {
    echo "$(date) update ${old:0:8} to ${new:0:8}"
    healthy && was_ok=1
    ./backup.sh || fail "$new" "the backup before it failed"
    git reset -q --hard "$new"
    if ! migrate; then
      # Postgres undid the failed step as a whole; mark it so, or it would block the corrected version.
      psql "$(db_url)" -qc "update _prisma_migrations set rolled_back_at = now() where finished_at is null and rolled_back_at is null"
      git reset -q --hard "$old"
      fail "$new" "the database step failed"
    fi
    restart
    if [ $was_ok = 1 ]; then
      for _ in 1 2 3 4 5 6 7 8 9; do sleep 5; healthy && break; done
      if ! healthy; then
        git reset -q --hard "$old"
        restart
        fail "$new" "it did not start"
      fi
    fi
    echo "$(date) done"
  } >>logs/update.log 2>&1
}
fail() {
  echo "$1" >.failed-version
  echo "$(date) FAILED: $2" # to the log
  echo "NextZen: update ${1:0:8} was not used, because $2. The old version keeps running. See $APP/logs/update.log" >&3
  exit 1
}
exec 3>&1 # cron mails this
main
exit 0
