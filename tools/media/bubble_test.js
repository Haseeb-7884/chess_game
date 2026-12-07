// Tests the floating window's geometry (lib/media/bubbleLayout.ts) and the saved-position cleaning (prefs.ts).
//   bash tools/media/build.sh && node tools/media/bubble_test.js
const assert = require('assert');
const Module = require('module');

// prefs.ts reads the device's storage: give it a tiny in-memory one.
const store = new Map();
const fakeStorage = {
  getItem: async (k) => (store.has(k) ? store.get(k) : null),
  setItem: async (k, v) => void store.set(k, v),
};
const realLoad = Module._load;
Module._load = function (request, ...rest) {
  if (request === '@react-native-async-storage/async-storage') return { __esModule: true, default: fakeStorage };
  return realLoad.call(this, request, ...rest);
};

const { MARGIN, travel, placeAt, clampPoint, fractionsOf } = require('./lib/bubbleLayout');
const { sanitizeBubble, DEFAULT_BUBBLE, loadMediaPrefs, saveMediaPrefs } = require('./lib/prefs');

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log('  ok  ' + name);
  } catch (e) {
    failures.push(name);
    console.log('FAIL  ' + name + '\n      ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n      ') : e));
  }
}
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

const box = { w: 390, h: 780 };
const win = { w: 208, h: 190 };
const bub = { w: 60, h: 60 };

(async () => {
  await test('travel keeps the margin free on both sides and never goes negative', () => {
    assert.strictEqual(travel(390, 208), 390 - 208 - 2 * MARGIN);
    assert.strictEqual(travel(100, 208), 0);
    assert.strictEqual(travel(0, 0), 0);
  });

  await test('corners: (0,0) is top-left, (1,1) is bottom-right, both 8 px inside', () => {
    assert.deepStrictEqual(placeAt(box, win, { fx: 0, fy: 0 }), { x: MARGIN, y: MARGIN });
    const br = placeAt(box, win, { fx: 1, fy: 1 });
    near(br.x + win.w, box.w - MARGIN);
    near(br.y + win.h, box.h - MARGIN);
  });

  await test('fractions outside 0..1 or not numbers are pulled back inside', () => {
    assert.deepStrictEqual(placeAt(box, win, { fx: -5, fy: 9 }), placeAt(box, win, { fx: 0, fy: 1 }));
    assert.deepStrictEqual(placeAt(box, win, { fx: NaN, fy: Infinity }), placeAt(box, win, { fx: 0, fy: 0 }));
  });

  await test('clampPoint keeps a dragged corner inside, from every side', () => {
    assert.deepStrictEqual(clampPoint(box, win, { x: -500, y: -500 }), { x: MARGIN, y: MARGIN });
    const far = clampPoint(box, win, { x: 9999, y: 9999 });
    near(far.x + win.w, box.w - MARGIN);
    near(far.y + win.h, box.h - MARGIN);
    assert.deepStrictEqual(clampPoint(box, win, { x: 100, y: 200 }), { x: 100, y: 200 });
  });

  await test('fractionsOf is the inverse of placeAt', () => {
    for (const f of [{ fx: 0, fy: 0 }, { fx: 1, fy: 0.28 }, { fx: 0.37, fy: 0.81 }, { fx: 1, fy: 1 }]) {
      const back = fractionsOf(box, win, placeAt(box, win, f));
      near(back.fx, f.fx);
      near(back.fy, f.fy);
    }
  });

  await test('fractionsOf clamps a point that was dropped outside', () => {
    assert.deepStrictEqual(fractionsOf(box, win, { x: -40, y: 5000 }), { fx: 0, fy: 1 });
  });

  await test('window -> bubble -> window in the same corner stays in that corner', () => {
    for (const f of [{ fx: 1, fy: 1 }, { fx: 1, fy: 0 }, { fx: 0, fy: 1 }, { fx: 0, fy: 0 }]) {
      const w = placeAt(box, win, f);
      const b = placeAt(box, bub, f);
      // The corner the item hugs is the same one for both sizes.
      near(f.fx === 1 ? b.x + bub.w : b.x, f.fx === 1 ? w.x + win.w : w.x);
      near(f.fy === 1 ? b.y + bub.h : b.y, f.fy === 1 ? w.y + win.h : w.y);
    }
  });

  await test('after a rotation the remembered fractions still land completely on screen', () => {
    const land = { w: 780, h: 390 };
    for (const f of [{ fx: 1, fy: 1 }, { fx: 0.5, fy: 0.5 }, { fx: 0, fy: 0 }]) {
      const p = placeAt(land, win, f);
      assert.ok(p.x >= 0 && p.y >= 0 && p.x + win.w <= land.w && p.y + win.h <= land.h, JSON.stringify([f, p]));
    }
  });

  await test('a game area smaller than the window pins it to the top-left instead of going negative', () => {
    const tiny = { w: 150, h: 120 };
    assert.deepStrictEqual(placeAt(tiny, win, { fx: 1, fy: 1 }), { x: MARGIN, y: MARGIN });
    assert.deepStrictEqual(fractionsOf(tiny, win, { x: 77, y: 77 }), { fx: 0, fy: 0 });
  });

  await test('sanitizeBubble: good data passes through', () => {
    assert.deepStrictEqual(sanitizeBubble({ fx: 0.25, fy: 0.75, minimized: true }), { fx: 0.25, fy: 0.75, minimized: true });
  });

  await test('sanitizeBubble: damaged or missing data falls back to the default piece by piece', () => {
    assert.deepStrictEqual(sanitizeBubble(undefined), DEFAULT_BUBBLE);
    assert.deepStrictEqual(sanitizeBubble(null), DEFAULT_BUBBLE);
    assert.deepStrictEqual(sanitizeBubble('nope'), DEFAULT_BUBBLE);
    assert.deepStrictEqual(sanitizeBubble({ fx: 'x', fy: NaN, minimized: 'yes' }), DEFAULT_BUBBLE);
    assert.deepStrictEqual(sanitizeBubble({ fx: 7, fy: -3, minimized: false }), { fx: 1, fy: 0, minimized: false });
    assert.deepStrictEqual(sanitizeBubble({ fx: 0.4 }), { fx: 0.4, fy: DEFAULT_BUBBLE.fy, minimized: DEFAULT_BUBBLE.minimized });
  });

  await test('the default window position starts below the top bar and above the first-move squares', () => {
    // 390x780 phone: the default must not be at the very top or the very bottom of the free space.
    assert.ok(DEFAULT_BUBBLE.fx === 1 && DEFAULT_BUBBLE.fy > 0.1 && DEFAULT_BUBBLE.fy < 0.5);
    assert.strictEqual(DEFAULT_BUBBLE.minimized, false);
  });

  await test('prefs round trip: position + bubble state are saved and loaded back', async () => {
    store.clear();
    await saveMediaPrefs({ standby: true, blocked: ['u1'], bubble: { fx: 0.2, fy: 0.6, minimized: true } });
    const back = await loadMediaPrefs();
    assert.deepStrictEqual(back, { standby: true, blocked: ['u1'], bubble: { fx: 0.2, fy: 0.6, minimized: true } });
  });

  await test('prefs from an older version (no bubble yet) load fine with no saved position', async () => {
    store.clear();
    store.set('chessverse.media.v1', JSON.stringify({ standby: false, blocked: ['a'] }));
    const back = await loadMediaPrefs();
    assert.strictEqual(back.standby, false);
    assert.deepStrictEqual(back.blocked, ['a']);
    assert.strictEqual(back.bubble, undefined);
  });

  await test('prefs with a damaged bubble are cleaned; broken JSON gives the defaults', async () => {
    store.clear();
    store.set('chessverse.media.v1', JSON.stringify({ standby: true, blocked: [], bubble: { fx: 'x', fy: 9, minimized: 'yes' } }));
    const back = await loadMediaPrefs();
    assert.deepStrictEqual(back.bubble, { fx: DEFAULT_BUBBLE.fx, fy: 1, minimized: false });
    store.set('chessverse.media.v1', '{not json');
    const broken = await loadMediaPrefs();
    assert.strictEqual(broken.standby, true);
    assert.deepStrictEqual(broken.blocked, []);
  });

  console.log(`\n${passed} passed, ${failures.length} failed`);
  process.exit(failures.length ? 1 : 0);
})();
