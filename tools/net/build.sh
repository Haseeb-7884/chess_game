#!/bin/bash
# Compiles the request time-limit code (lib/netFetch.ts) and the code that uses it (lib/supabase.ts, lib/game.ts) to
# CommonJS for the Node test. Output goes to node_modules/.cache so no generated files end up in the repo.
#   bash tools/net/build.sh && node tools/net/test.js
cd "$(dirname "$0")/../.."
rm -rf node_modules/.cache/chessverse-net-test
./node_modules/.bin/tsc lib/netFetch.ts lib/supabase.ts lib/game.ts tools/net/stubs.d.ts --ignoreConfig --outDir node_modules/.cache/chessverse-net-test --rootDir . --module commonjs --target es2020 --skipLibCheck --esModuleInterop --ignoreDeprecations 6.0 --moduleResolution node10 --strict --noImplicitAny false --types node 2>&1 | head -20
