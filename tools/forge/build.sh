#!/bin/bash
# Compiles the pure-logic lib files (no React Native imports) to CommonJS so the Node tools here can use the
# SAME engine / coach / puzzle-judging code as the app.  Run from anywhere:  bash tools/forge/build.sh
cd "$(dirname "$0")/../.."
rm -rf tools/forge/lib
files="lib/engine.ts lib/openings.ts"
for f in lib/brand.ts lib/coach.ts lib/book.ts lib/repertoire.ts lib/trainer.ts lib/puzzles.ts lib/puzzleData.ts lib/moves.ts; do [ -f $f ] && files="$files $f"; done
./node_modules/.bin/tsc $files --ignoreConfig --outDir tools/forge/lib --module commonjs --target es2020 --skipLibCheck --esModuleInterop --ignoreDeprecations 6.0 --moduleResolution node10 2>&1 | head -20
