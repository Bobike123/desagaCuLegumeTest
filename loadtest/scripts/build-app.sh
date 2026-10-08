#!/usr/bin/env bash
# Builds a production bundle of the app in loadtest/build/app (a COPY of the repo working tree).
# - adapter-vercel -> adapter-node swap happens only in the copy (repo is not modified)
# - .env* files are NOT copied; a bench .env pointing at the local gateway is generated
#   ($env/static/* values are baked at build time, so no cloud keys can leak in)
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/guard.mjs --infra-only
set -a; source infra/.env; set +a
ROOT=$(cd .. && pwd); DEST=build/app
mkdir -p build
rm -rf "$DEST/src" "$DEST/static" "$DEST/build" "$DEST/.svelte-kit"; mkdir -p "$DEST"
( cd "$ROOT" && tar cf - --exclude=./node_modules --exclude=./.git --exclude=./.svelte-kit --exclude=./.vercel \
  --exclude='./.env*' --exclude=./loadtest --exclude=./supabase . ) | tar xf - -C "$DEST"
[ -d $DEST/node_modules ] || cp -a --reflink=auto "$ROOT/node_modules" $DEST/node_modules
( cd $DEST && npm ls @sveltejs/adapter-node >/dev/null 2>&1 || npm i --no-save --no-audit --no-fund @sveltejs/adapter-node@^5 >/dev/null )
sed -i 's#@sveltejs/adapter-vercel#@sveltejs/adapter-node#; s#adapter({ regions: \["dub1"\] })#adapter()#' $DEST/svelte.config.js
cat > $DEST/.env <<ENV
PUBLIC_SUPABASE_URL=http://127.0.0.1:55321
PUBLIC_SUPABASE_ANON_KEY=$BENCH_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=$BENCH_SERVICE_KEY
ENV
cp $DEST/.env build/.env
export PUBLIC_SUPABASE_URL=http://127.0.0.1:55321
( cd $DEST && npx vite build 2>&1 | tail -5 )
# Safety: the bundle must not mention any supabase.co host
if grep -rqE 'supabase\.co' $DEST/build 2>/dev/null; then echo "ABORT: cloud host found in bundle"; exit 3; fi
echo "build ok -> $DEST/build"
