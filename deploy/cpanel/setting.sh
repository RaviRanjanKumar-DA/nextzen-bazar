#!/usr/bin/env bash
# Changes one setting without showing it: bash setting.sh MSG91_AUTH_KEY
# Several that belong together: bash setting.sh MSG91_AUTH_KEY MSG91_OTP_TEMPLATE_ID SMS_PROVIDER
set -euo pipefail
. "$(dirname "$0")/lib.sh"
[ $# -gt 0 ] || { echo 'Use: bash setting.sh NAME [NAME …]'; exit 1; }
cp .env tmp/env.old
trap 'rm -f tmp/env.old tmp/env.new' EXIT
for key in "$@"; do
  [[ $key =~ ^[A-Z][A-Z0-9_]*$ ]] || { echo "$key is not a setting name"; cat tmp/env.old >.env; exit 1; }
  read -rsp "Paste the value for $key (it stays hidden), then Enter: " value; echo
  if [[ $value == *"'"* ]]; then echo "The value may not contain a ' sign."; cat tmp/env.old >.env; exit 1; fi
  [[ $value =~ ^[A-Za-z0-9_.:/@+=,?%\&-]*$ ]] || value="'$value'"
  { grep -v "^$key=" .env || true; echo "$key=$value"; } >tmp/env.new
  cat tmp/env.new >.env
done
if ! "$NODE" -e 'try { require("./apps/api/dist/config/env.js").loadEnv() } catch (e) { console.log(e.message); process.exit(1) }'; then
  cat tmp/env.old >.env
  echo 'Nothing was changed.'
  exit 1
fi
restart
echo "Saved. The API restarts with the next visit."
