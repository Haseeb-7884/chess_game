// Tests for who may get a voice & video pass (supabase/functions/media-token/access.ts).
const assert = require('assert');
const { decideAccess, isUuid, roomName, Throttle } = require('./lib/access');

const G = '123e4567-e89b-42d3-a456-426614174000';
const W = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const X = 'cccccccc-cccc-4ccc-cccc-cccccccccccc';
const game = (o = {}) => ({ id: G, white_id: W, black_id: B, status: 'active', ...o });

let n = 0;
const t = (name, fn) => {
  fn();
  n++;
  console.log('  ok  ' + name);
};

t('white player of an active game gets a pass for the game room', () => {
  const d = decideAccess(game(), W);
  assert.deepStrictEqual(d, { ok: true, role: 'white', room: 'chessverse-game-' + G });
});
t('black player too', () => assert.strictEqual(decideAccess(game(), B).role, 'black'));
t('a stranger is refused (403), same answer as a game that does not exist', () => {
  const a = decideAccess(game(), X);
  const b = decideAccess(null, X);
  assert.strictEqual(a.ok, false);
  assert.strictEqual(a.status, 403);
  assert.deepStrictEqual(a, b);
});
t('waiting game (no black player yet): only white could ask, and is told it is not active', () => {
  const d = decideAccess(game({ black_id: null, status: 'waiting' }), W);
  assert.strictEqual(d.ok, false);
  assert.strictEqual(d.status, 409);
});
t('null black_id never matches an empty / undefined user', () => {
  assert.strictEqual(decideAccess(game({ black_id: null }), '').ok, false);
  assert.strictEqual(decideAccess(game({ black_id: null }), undefined).ok, false);
});
t('finished games get no pass', () => {
  assert.strictEqual(decideAccess(game({ status: 'completed' }), W).status, 409);
});
t('only real uuids are accepted as game ids', () => {
  assert.ok(isUuid(G));
  for (const bad of ['', 'abc', '../etc/passwd', G + 'x', null, 42, undefined, "' or 1=1 --"]) assert.ok(!isUuid(bad), String(bad));
});
t('room name is derived from the game id only', () => assert.strictEqual(roomName(G), 'chessverse-game-' + G));
t('throttle: allows 3 per window then refuses, then allows again', () => {
  const th = new Throttle(3, 1000);
  assert.ok(th.allow('u', 0) && th.allow('u', 10) && th.allow('u', 20));
  assert.ok(!th.allow('u', 30));
  assert.ok(th.allow('other', 30));
  assert.ok(th.allow('u', 1100));
});
console.log(`\n${n} passed`);
