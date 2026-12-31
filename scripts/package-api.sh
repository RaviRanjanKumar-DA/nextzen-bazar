#!/usr/bin/env bash
# Builds the ready-to-run API package for a cPanel server: bash scripts/package-api.sh <empty folder>
# The server is too small to build on, so it only pulls this (branch `deploy`). Never holds secrets.
set -euo pipefail
cd "$(dirname "$0")/.."
out=${1:?Give an empty folder}
mkdir -p "$out"
out=$(cd "$out" && pwd)
[ -z "$(ls -A "$out")" ] || { echo "$out is not empty" >&2; exit 1; }
targets=(rhel-openssl-1.1.x rhel-openssl-3.0.x) # AlmaLinux / CloudLinux 8 and 9
app=$out/apps/api

# The versions from the lockfile, as plain files instead of links, and only what the API needs.
pnpm --filter @nextzen/api deploy --prod \
  --config.inject-workspace-packages=true --config.node-linker=hoisted "$app"
rm -rf "${app:?}"/{src,tsconfig.json,nest-cli.json,eslint.config.mjs}
rm -rf "${app:?}"/node_modules/{typescript,.pnpm,.modules.yaml,.pnpm-workspace-state-v1.json}
find "$app/node_modules" -type d -name .bin -prune -exec rm -r {} +
find "$app/dist" \( -name '*.test.js' -o -name '*.map' -o -name '*.d.ts' \) -delete
find "$app/node_modules" -type f \( -name '*.map' -o -name '*.md' -o -name '*.d.ts' -o -name '*.d.mts' -o -name '*.d.cts' \) -delete

# This server's database has no pgvector, and nothing uses it yet.
schema=$app/prisma/schema.prisma
init=$app/prisma/migrations/20261203000000_init/migration.sql
sed -i 's/extensions = \[vector, /extensions = [/' "$schema"
sed -i '/CREATE EXTENSION IF NOT EXISTS "vector"/d' "$init"
if grep -rqi 'vector' "$schema" "$app/prisma/migrations"; then
  echo 'Something in the database uses pgvector now: the server needs it, or this script must change.' >&2
  exit 1
fi

# The older spelling, which PostgreSQL 10 (the default of AlmaLinux 8) also understands.
sed -i 's/EXECUTE FUNCTION /EXECUTE PROCEDURE /' "$app"/prisma/migrations/*/migration.sql
# Before version 12, a new enum value must be added on its own: one small migration for each.
for f in $(grep -l '^ALTER TYPE .* ADD VALUE' "$app"/prisma/migrations/*/migration.sql); do
  dir=$(dirname "$f")
  stamp=$(basename "$dir" | cut -d_ -f1)
  n=0
  grep '^ALTER TYPE .* ADD VALUE' "$f" | while read -r line; do
    n=$((n + 1))
    mkdir "$app/prisma/migrations/${stamp}_0_enum_$n" # sorts before the rest
    echo "$line" > "$app/prisma/migrations/${stamp}_0_enum_$n/migration.sql"
  done
  sed -i '/^ALTER TYPE .* ADD VALUE/d' "$f"
done

# Database engines for the server's system, not for the machine that builds.
list=$(printf '"%s", ' "${targets[@]}")
sed -i "s/provider        = \"prisma-client-js\"/&\n  binaryTargets   = [${list%, }]/" "$schema"
grep -q binaryTargets "$schema"
PRISMA_CLI_BINARY_TARGETS=$(IFS=,; echo "${targets[*]}")
export PRISMA_CLI_BINARY_TARGETS
(cd "$app" && node node_modules/@prisma/engines/dist/scripts/postinstall.js)
(cd "$app" && DATABASE_URL=postgresql://x node node_modules/prisma/build/index.js generate --schema prisma/schema.prisma >/dev/null)
find "$app/node_modules" -type f \( -name '*query_engine-*' -o -name 'schema-engine-*' \) ! -name '*rhel-openssl-*' -delete
# Prisma's versions for browsers and other databases, and an extra copy of the engine.
find "$app/node_modules/@prisma/client/runtime" "$app/node_modules/.prisma/client" "$app/node_modules/prisma/build" \
  -type f -name 'query_*_bg.*' -delete
find "$app/node_modules/prisma" -maxdepth 1 -type f -name 'libquery_engine-*' -delete
find "$app/node_modules/.prisma" -type f -name '*.d.ts' -delete
for t in "${targets[@]}"; do
  [ -f "$app/node_modules/@prisma/engines/schema-engine-$t" ] || { echo "No migration engine for $t" >&2; exit 1; }
  [ -f "$app/node_modules/.prisma/client/libquery_engine-$t.so.node" ] || { echo "No database engine for $t" >&2; exit 1; }
done

cp deploy/cpanel/* "$out/"
mv "$out/gitignore" "$out/.gitignore"
echo '{ "name": "nextzen-api", "private": true, "version": "1.0.0" }' > "$out/package.json"
if [ -n "$(find "$out" -type l)" ]; then echo 'The package has links' >&2; exit 1; fi
du -sh "$out"
