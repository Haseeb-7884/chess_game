#!/bin/bash
# Compiles the pure media logic (lib/media: types, quality, reactions, session + the token function's access rules) to
# CommonJS for the Node tests.   bash tools/media/build.sh && node tools/media/test.js && node tools/media/access_test.js
cd "$(dirname "$0")/../.."
./node_modules/.bin/tsc lib/media/types.ts lib/media/quality.ts lib/media/reactions.ts lib/media/session.ts lib/media/livekitTransport.ts lib/media/transport.native.ts lib/media/transport.ts lib/media/bubbleLayout.ts lib/media/prefs.ts tools/media/stubs.d.ts supabase/functions/media-token/access.ts --ignoreConfig --outDir tools/media/lib --rootDir . --module commonjs --target es2020 --skipLibCheck --esModuleInterop --ignoreDeprecations 6.0 --moduleResolution node10 --strict 2>&1 | head -20
# tsc keeps the folder structure; flatten the access rules next to the others for the tests.
cp tools/media/lib/supabase/functions/media-token/access.js tools/media/lib/access.js 2>/dev/null
cp tools/media/lib/lib/media/*.js tools/media/lib/ 2>/dev/null
