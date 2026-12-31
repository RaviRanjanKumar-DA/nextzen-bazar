#!/usr/bin/env bash
# First setup on the server: bash setup.sh   Safe to run again: it keeps what is already done.
set -euo pipefail
. "$(dirname "$0")/lib.sh"
ask() { # ask VARIABLE "Question" [default]
  local v=''
  while [ -z "$v" ]; do read -rp "$2${3:+ [$3]}: " v; v=${v:-${3:-}}; done
  printf -v "$1" %s "$v"
}
hidden() {
  local v=''
  while [ -z "$v" ]; do read -rsp "$2 (it stays hidden): " v; echo; done
  printf -v "$1" %s "$v"
}
random() { "$NODE" -p 'require("crypto").randomBytes(+process.argv[1]).toString(process.argv[2])' "$1" "$2"; }
enc() { V=$1 "$NODE" -p 'encodeURIComponent(process.env.V).replace(/[!\x27()*]/g, (c) => "%" + c.charCodeAt(0).toString(16))'; }
for c in psql pg_dump git curl flock; do
  command -v $c >/dev/null || { echo "The program $c is missing on this server. Tell the NextZen chat."; exit 1; }
done

echo "Node $("$NODE" -v), folder $APP"
if [ ! -f .env ]; then
  ask domain 'Address of the API, for example api.example.com'
  domain=${domain#http*://}; domain=${domain%%/*}
  ask web 'Address of the website' 'https://nextzen-bazar.vercel.app'
  web=${web%/}
  [[ $web == http* ]] || web=https://$web
  ask db_name 'Database name (as cPanel shows it, with the prefix)'
  ask db_user 'Database user (with the prefix)'
  hidden db_pass 'Database password'
  url="postgresql://$(enc "$db_user"):$(enc "$db_pass")@${DB_HOST:-localhost}:${DB_PORT:-5432}/$(enc "$db_name")"
  psql "$url" -qtc 'select 1' >/dev/null || { echo 'The database did not accept this. Check the name, user and password, and that the user is added to the database.'; exit 1; }
  cat >tmp/env.new <<END
NODE_ENV=production
API_URL=https://$domain
WEB_URL=$web
TRUST_PROXY=1
WEB_PROXY_SECRET=$(random 32 hex)
DATABASE_URL=$url?schema=public&connection_limit=5&pool_timeout=20
REDIS_URL=postgres
LOG_LEVEL=warn
JWT_ACCESS_SECRET=$(random 48 hex)
JWT_REFRESH_SECRET=$(random 48 hex)
ENCRYPTION_KEY=$(random 32 base64)
SMS_PROVIDER=none
PAYMENT_PROVIDER=mock
STORAGE_PROVIDER=local
END
  mv tmp/env.new .env
  echo 'Settings saved in .env, with new secret keys.'
fi

echo 'Checking the database…'
db=$(db_url)
version=$(psql "$db" -qtAc 'show server_version_num')
echo "PostgreSQL $(psql "$db" -qtAc 'show server_version')"
[ "$version" -ge 100000 ] || { echo 'PostgreSQL 10 or newer is needed. Tell the NextZen chat this version.'; exit 1; }
missing=
for e in citext pg_trgm pgcrypto; do
  psql "$db" -qc "create extension if not exists $e" >/dev/null 2>>logs/setup.log || missing="$missing $e"
done
if [ -n "$missing" ]; then
  name=$(psql "$db" -qtAc 'select current_database()')
  sql=$(for e in $missing; do printf 'create extension if not exists %s; ' "$e"; done)
  echo
  echo 'One step needs the server owner (root). Open WHM > Terminal, paste this, then run setup.sh again:'
  echo
  echo "  cd /tmp && sudo -u postgres psql -d '$name' -c '${sql% }'"
  echo
  echo "If it says 'could not open extension control file', first run: dnf install postgresql-contrib"
  exit 1
fi
migrate

if [ "$(psql "$db" -qtAc "select count(*) from user_roles ur join roles r on r.id = ur.role_id where r.key = 'admin'")" = 0 ]; then
  ask phone 'Mobile number of the main admin' '+918851015209'
  phone=+91$(printf %s "$phone" | tr -cd 0-9 | tail -c 10)
  while :; do
    hidden pass 'New admin password, at least 10 characters'
    hidden again 'The same password again'
    [ "$pass" = "$again" ] && [ ${#pass} -ge 10 ] && break
    echo 'They differ or are too short. Try again.'
  done
  SEED_ADMIN_PHONE=$phone SEED_ADMIN_PASSWORD=$pass "$NODE" apps/api/dist/db/seed.js
fi
if [ "$(psql "$db" -qtAc 'select count(*) from directory_listings')" = 0 ]; then
  echo 'Loading the shops and places of Bettiah and Motihari…'
  "$NODE" apps/api/dist/directory/import.js
fi

chmod +x ./*.sh
if command -v crontab >/dev/null; then
  {
    crontab -l 2>/dev/null | grep -vF "$APP/" || true
    echo "*/5 * * * * $APP/update.sh"
    echo "30 2 * * * $APP/backup.sh"
    echo "* * * * * curl -fsS -m 50 $(setting API_URL)/v1/health >/dev/null 2>&1 # $APP/"
  } | crontab - && echo 'Automatic updates, daily backup and the health check are on.'
else
  echo "Add these in cPanel > Cron Jobs: every 5 minutes $APP/update.sh, and daily $APP/backup.sh"
fi
restart
echo
if healthy; then
  echo "The API works: $(setting API_URL)/v1/health"
else
  echo "The API does not answer yet at $(setting API_URL)/v1/health"
  echo "In 'Setup Node.js App' check: start file app.js, variable NODE_OPTIONS = --disable-wasm-trap-handler. Then press Restart."
  tail -n 3 stderr.log 2>/dev/null || true
fi
echo
echo 'Put these in Vercel (Project > Settings > Environment Variables), then Redeploy:'
echo "  API_URL           $(setting API_URL)"
echo "  WEB_URL           $(setting WEB_URL)"
echo "  SMS_PROVIDER      $(setting SMS_PROVIDER)"
echo "  WEB_PROXY_SECRET  $(setting WEB_PROXY_SECRET)"
echo 'The last one is secret: only paste it in Vercel.'
