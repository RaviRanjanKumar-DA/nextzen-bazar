#!/usr/bin/env bash
# Daily copy of the database and photos, kept 14 days. They stay on this server: download one sometimes.
set -euo pipefail
. "$(dirname "$0")/lib.sh"
name=backups/$(date +%Y-%m-%d_%H%M%S)
# key_values holds only short-lived login codes.
if ! pg_dump --no-owner --exclude-table-data=key_values -Fc -f "$name.dump.part" "$(db_url)"; then
  rm -f "$name.dump.part"
  echo "NextZen: the database backup FAILED"
  exit 1
fi
mv "$name.dump.part" "$name.dump"
tar -czf backups/uploads.tar.gz.part uploads && mv backups/uploads.tar.gz.part backups/uploads.tar.gz
find backups -name '*.dump' -mtime +14 -delete
