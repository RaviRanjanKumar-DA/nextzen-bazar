# Shared by the other scripts.
cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1
APP=$PWD
umask 077
export NODE_OPTIONS=--disable-wasm-trap-handler TOKIO_WORKER_THREADS=2
export PRISMA_HIDE_UPDATE_MESSAGE=1 CHECKPOINT_DISABLE=1
mkdir -p logs tmp backups uploads

for n in "$HOME"/nodevenv/*/22/bin/node "$HOME"/nodevenv/*/*/22/bin/node /opt/alt/alt-nodejs22/root/usr/bin/node \
  /opt/cpanel/ea-nodejs22/bin/node "$(command -v node 2>/dev/null)"; do
  if [ -x "$n" ] && "$n" -e 'const [a,b]=process.versions.node.split(".");process.exit(a>22||(a==22&&b>=12)?0:1)' 2>/dev/null; then
    NODE=$n
    break
  fi
done
[ -n "${NODE:-}" ] || { echo "Node.js 22.12 or newer was not found. Create the app in 'Setup Node.js App' first (version 22)."; exit 1; }

PATH=$PATH:$(ls -d /usr/pgsql-*/bin 2>/dev/null | sort -V | tail -1 || true)

setting() { sed -n "s/^$1=//p" .env | tail -1; }
# The database address without Prisma's own options, for psql and pg_dump.
db_url() { setting DATABASE_URL | sed 's/?.*//'; }
migrate() {
  DATABASE_URL=$(setting DATABASE_URL) "$NODE" apps/api/node_modules/prisma/build/index.js migrate deploy --schema apps/api/prisma/schema.prisma
}
restart() { touch tmp/restart.txt; }
healthy() { curl -fsS -m 20 "$(setting API_URL)/v1/health" >/dev/null 2>&1; }
