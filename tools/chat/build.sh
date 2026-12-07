#!/bin/bash
# Compiles the pure chat logic (lib/chat) to CommonJS for the Node tests.
#   bash tools/chat/build.sh && node tools/chat/test.js
cd "$(dirname "$0")/../.."
./node_modules/.bin/tsc lib/chat/catalog.ts lib/chat/protocol.ts lib/chat/session.ts lib/chat/supabaseTransport.ts lib/chat/prefs.ts lib/chat/filter.ts tools/chat/stubs.d.ts --ignoreConfig --outDir tools/chat/lib --rootDir . --module commonjs --target es2020 --skipLibCheck --esModuleInterop --ignoreDeprecations 6.0 --moduleResolution node10 --strict 2>&1 | head -20
cp tools/chat/lib/lib/chat/*.js tools/chat/lib/ 2>/dev/null
