#!/bin/bash
# Compiles the pure highlight logic (lib/highlights) to CommonJS for the Node tests.
#   bash tools/highlights/build.sh && node tools/highlights/test.js
cd "$(dirname "$0")/../.."
rm -rf tools/highlights/lib
./node_modules/.bin/tsc lib/highlights/detect.ts lib/highlights/cardSvg.ts lib/highlights/pieceSvg.ts lib/highlights/caption.ts lib/engine.ts tools/highlights/stubs.d.ts --ignoreConfig --outDir tools/highlights/lib --rootDir . --module commonjs --target es2020 --skipLibCheck --esModuleInterop --ignoreDeprecations 6.0 --moduleResolution node10 --strict 2>&1 | head -20
cp tools/highlights/lib/lib/highlights/*.js tools/highlights/lib/ 2>/dev/null
cp tools/highlights/lib/lib/*.js tools/highlights/lib/ 2>/dev/null
