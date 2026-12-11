// Tests for the request time limit (lib/netFetch.ts) and how online moves behave on a stalled connection.
// Runs the real lib/supabase.ts + lib/game.ts against a tiny local server - no phone, no real backend.
//   bash tools/net/build.sh && node tools/net/test.js      (takes about 2 minutes: the real time limit is 15 s)
const assert = require('assert');
const http = require('http');
const path = require('path');
const Module = require('module');

const OUT = path.join(__dirname, '../../node_modules/.cache/chessverse-net-test/lib');

// React Native pieces that lib/supabase.ts imports, replaced for Node.
const store = new Map();
const stubs = {
  'react-native': {
    AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
    Platform: { OS: 'android' },
  },
  '@react-native-async-storage/async-storage': {
    __esModule: true,
    default: {
      getItem: async (k) => (store.has(k) ? store.get(k) : null),
      setItem: async (k, v) => void store.set(k, v),
      removeItem: async (k) => void store.delete(k),
    },
  },
  'react-native-get-random-values': {},
  'react-native-url-polyfill/auto': {},
};
const realLoad = Module._load;
Module._load = function (request, ...rest) {
  if (Object.prototype.hasOwnProperty.call(stubs, request)) return stubs[request];
  return realLoad.call(this, request, ...rest);
};

// ---- fake backend --------------------------------------------------------------------------------------------------
const ROW = {
  id: 'g1', room_code: 'ABCD', white_id: 'w', black_id: 'b', fen: 'x', pgn: '1. e4', turn: 'b', status: 'active',
  result: null, move_count: 1, updated_at: '2026-12-11T00:00:00Z',
};
const state = { stallFunction: false, stallRest: false, stallAll: false, calls: [] };
const held = [];
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const url = req.url.split('?')[0];
    state.calls.push(url);
    const stall = state.stallAll || (url === '/functions/v1/make-move' && state.stallFunction) ||
      (url.startsWith('/rest/v1/games') && state.stallRest);
    if (stall) return void held.push(res); // never answer: a stalled connection
    const send = (status, data) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(data));
    };
    if (url === '/rest/v1/rpc/server_time') return send(200, new Date().toISOString());
    if (url === '/functions/v1/make-move') return send(200, { ...ROW, move_count: 2 });
    if (url === '/rest/v1/rpc/make_move') return send(200, { ...ROW, move_count: 2 });
    if (url.startsWith('/rest/v1/games')) return send(200, ROW);
    send(404, { message: 'not found' });
  });
});

let passed = 0;
const failures = [];
async function test(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  } catch (e) {
    failures.push(name);
    console.log(`  FAIL ${name}\n       ${e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n       ') : e}`);
  }
}
const reset = () => {
  state.stallFunction = state.stallRest = state.stallAll = false;
  state.calls = [];
  while (held.length) held.pop().destroy();
};

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  process.env.EXPO_PUBLIC_SUPABASE_URL = base;
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'test-key';

  const { createFetchWithTimeout, isRequestTimeout, REQUEST_TIMEOUT_MS } = require(path.join(OUT, 'netFetch'));
  const game = require(path.join(OUT, 'game'));

  console.log('netFetch');
  await test('a stalled request fails with a timeout after the limit', async () => {
    reset();
    state.stallAll = true;
    const f = createFetchWithTimeout(300);
    const t0 = Date.now();
    await assert.rejects(f(`${base}/anything`), (e) => isRequestTimeout(e) && e.name === 'TimeoutError');
    const took = Date.now() - t0;
    assert.ok(took >= 280 && took < 2000, `took ${took} ms`);
  });
  await test('a quick answer passes straight through', async () => {
    reset();
    const res = await createFetchWithTimeout(300)(`${base}/rest/v1/rpc/server_time`, { method: 'POST' });
    assert.strictEqual(res.status, 200);
  });
  await test("the caller's own cancel is reported as a cancel, not a timeout", async () => {
    reset();
    state.stallAll = true;
    const ctl = new AbortController();
    const p = createFetchWithTimeout(5000)(`${base}/anything`, { signal: ctl.signal });
    setTimeout(() => ctl.abort(), 50);
    await assert.rejects(p, (e) => !isRequestTimeout(e) && /abort/i.test(String(e && (e.name + e.message))));
  });
  await test('the real time limit is 15 s', () => assert.strictEqual(REQUEST_TIMEOUT_MS, 15000));

  console.log('online moves on a stalled connection (real lib/supabase.ts + lib/game.ts)');
  const args = { fen: 'x', pgn: '1. e4 e5', nextTurn: 'w', from: 'e7', to: 'e5', expectedMoveCount: 1 };
  await test('make-move stalls: the send fails as "retry", does NOT switch to the backup path', async () => {
    reset();
    state.stallFunction = true;
    const t0 = Date.now();
    let err;
    try {
      await game.submitMove('g1', args);
    } catch (e) {
      err = e;
    }
    const took = Date.now() - t0;
    assert.ok(err, 'expected the send to fail');
    assert.ok(game.isRetryableError(err), `not retryable: ${err && err.message}`);
    assert.ok(took >= 14500 && took < 20000, `took ${took} ms`);
    assert.ok(!state.calls.includes('/rest/v1/rpc/make_move'), `backup path used: ${state.calls.join(', ')}`);
  });
  await test('connection recovers: the retried move goes through the make-move function', async () => {
    reset();
    const row = await game.submitMove('g1', args);
    assert.strictEqual(row.move_count, 2);
    assert.deepStrictEqual(state.calls.filter((c) => c.includes('make')), ['/functions/v1/make-move']);
  });
  await test('loading a game on a stalled connection gives up instead of hanging (4 tries, as the library retries reads)', async () => {
    // supabase-js retries a failed read 3 more times (after 1, 2 and 4 s), so a dead connection ends after
    // 4 x 15 s + 7 s. Before the time limit it never ended at all.
    reset();
    state.stallRest = true;
    const t0 = Date.now();
    const g = await game.fetchGame('g1');
    const took = Date.now() - t0;
    assert.strictEqual(g, null);
    assert.strictEqual(state.calls.filter((c) => c.startsWith('/rest/v1/games')).length, 4);
    assert.ok(took >= 66000 && took < 75000, `took ${took} ms`);
  });
  await test('a read that stalls once succeeds on the library retry', async () => {
    reset();
    state.stallRest = true;
    setTimeout(() => (state.stallRest = false), 16000); // the connection recovers during the first wait
    const g = await game.fetchGame('g1');
    assert.ok(g && g.id === 'g1', 'expected the game');
  });

  reset();
  console.log(`\n${passed} passed, ${failures.length} failed`);
  server.close();
  process.exit(failures.length ? 1 : 0);
})();
