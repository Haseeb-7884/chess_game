// Unit tests for the chat module's logic (protocol, session, transport, saved settings), with fake transports and a fake
// clock - no phone, no network.   bash tools/chat/build.sh && node tools/chat/test.js
const assert = require('assert');
const Module = require('module');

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

const { EMOJIS, PHRASES, emojiOf, phraseOf } = require('./lib/catalog');
const P = require('./lib/protocol');
const { ChatSession, CHAT_LIMITS } = require('./lib/session');
const { createSupabaseChatTransport } = require('./lib/supabaseTransport');
const { sanitizeChatPrefs, loadChatPrefs, saveChatPrefs, DEFAULT_CHAT_PREFS } = require('./lib/prefs');
const { maskProfanity } = require('./lib/filter');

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
const flush = () => new Promise((r) => setImmediate(r));

// ---- fakes ----------------------------------------------------------------------------------------------------
class Clock {
  constructor() {
    this.t = 100000;
  }
  now() {
    return this.t;
  }
  advance(ms) {
    this.t += ms;
  }
}

class FakeTransport {
  constructor() {
    this.sent = [];
    this.handlers = null;
    this.closed = false;
    this.sendOk = true;
    this.sendHang = false;
    this.sendThrows = false;
  }
  open(h) {
    this.handlers = h;
  }
  async send(event, payload) {
    if (this.sendThrows) throw new Error('boom');
    this.sent.push({ event, payload });
    if (this.sendHang) return new Promise(() => {});
    return this.sendOk;
  }
  close() {
    this.closed = true;
  }
  // test helpers
  status(s, secure = true) {
    this.handlers.onStatus(s, secure);
  }
  deliver(event, payload) {
    this.handlers.onEvent(event, payload);
  }
  kinds() {
    return this.sent.map((s) => s.event);
  }
}

function make(opts = {}) {
  const clock = new Clock();
  const tr = new FakeTransport();
  const session = new ChatSession({ createTransport: () => tr, clock, filter: opts.filter });
  session.start('g1', { typed: !!opts.typed, muted: !!opts.muted, filter: opts.filter !== undefined });
  return { session, tr, clock };
}
/** A session that is connected and has finished the handshake with a peer who has typed chat on/off. */
function ready({ typed = true, peerTyped = true, secure = true, ...rest } = {}) {
  const x = make({ typed, ...rest });
  x.tr.status('ready', secure);
  x.tr.deliver('hi', P.buildHello(peerTyped, true));
  x.tr.sent.length = 0;
  return x;
}

(async () => {
  // ---- catalog & protocol -------------------------------------------------------------------------------------
  await test('catalog: ids unique, lookups only know our ids', () => {
    assert.strictEqual(new Set(EMOJIS.map((e) => e.id)).size, EMOJIS.length);
    assert.strictEqual(new Set(PHRASES.map((e) => e.id)).size, PHRASES.length);
    assert.strictEqual(emojiOf('fire'), '🔥');
    assert.strictEqual(phraseOf('gl'), 'Good luck!');
    for (const bad of ['constructor', '__proto__', 'toString', '', 'FIRE', null, undefined, 5, {}, ['fire']]) {
      assert.strictEqual(emojiOf(bad), null, String(bad));
      assert.strictEqual(phraseOf(bad), null, String(bad));
    }
  });

  await test('cleanText: strips control, zero-width and direction-override characters', () => {
    assert.strictEqual(P.cleanText('he\u0000llo​ wor‮ld﻿'), 'hello world');
    assert.strictEqual(P.cleanText('a\n\nb\tc\r\nd'), 'a b c d');
    assert.strictEqual(P.cleanText('  spaced    out  '), 'spaced out');
  });
  await test('cleanText: links are replaced, text around them kept', () => {
    assert.strictEqual(P.cleanText('see https://evil.example/x?y=1 now'), 'see [link] now');
    assert.strictEqual(P.cleanText('go to WWW.evil.com please'), 'go to [link] please');
    assert.strictEqual(P.cleanText('HTTP://a.b'), '[link]');
  });
  await test('cleanText: empty / non-string / only-invisible input gives null', () => {
    for (const v of ['', '   ', '​​', '\n\t', null, undefined, 42, {}, []]) assert.strictEqual(P.cleanText(v), null, JSON.stringify(v));
  });
  await test('cleanText: capped at 140 characters and never splits an emoji', () => {
    const long = 'x'.repeat(5000);
    assert.strictEqual(Array.from(P.cleanText(long)).length, P.MAX_TEXT);
    const emojis = '😀'.repeat(300);
    const out = P.cleanText(emojis);
    assert.strictEqual(Array.from(out).length, P.MAX_TEXT);
    assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(out), 'no lone surrogate');
  });
  await test('parseIncoming: accepts only exact, versioned, known payloads', () => {
    assert.deepStrictEqual(P.parseIncoming('rx', { v: 1, k: 'e', i: 'fire' }), { event: 'rx', kind: 'emoji', id: 'fire' });
    assert.deepStrictEqual(P.parseIncoming('rx', { v: 1, k: 'p', i: 'gl' }), { event: 'rx', kind: 'phrase', id: 'gl' });
    assert.deepStrictEqual(P.parseIncoming('tx', { v: 1, t: ' hi  there ' }), { event: 'tx', text: 'hi there' });
    assert.deepStrictEqual(P.parseIncoming('hi', { v: 1, typed: true }), { event: 'hi', typed: true, reply: false });
    assert.deepStrictEqual(P.parseIncoming('hi', { v: 1, typed: false, reply: true }), { event: 'hi', typed: false, reply: true });
    const bad = [
      ['rx', { v: 2, k: 'e', i: 'fire' }],
      ['rx', { k: 'e', i: 'fire' }],
      ['rx', { v: 1, k: 'e', i: 'gl' }], // phrase id sent as emoji
      ['rx', { v: 1, k: 'p', i: 'fire' }],
      ['rx', { v: 1, k: 'x', i: 'fire' }],
      ['rx', { v: 1, k: 'e', i: '<script>' }],
      ['rx', { v: 1, k: 'e', i: { toString: 1 } }],
      ['tx', { v: 1, t: 5 }],
      ['tx', { v: 1, t: '' }],
      ['tx', { v: 1 }],
      ['hi', { v: 1, typed: 'yes' }],
      ['hi', { v: 1 }],
      ['zz', { v: 1 }],
      ['rx', null],
      ['rx', 'fire'],
      ['rx', 7],
      ['rx', undefined],
    ];
    for (const [e, p] of bad) assert.strictEqual(P.parseIncoming(e, p), null, e + ' ' + JSON.stringify(p));
  });
  await test('builders produce payloads the parser accepts', () => {
    assert.ok(P.parseIncoming('rx', P.buildReaction('emoji', 'gg')));
    assert.ok(P.parseIncoming('rx', P.buildReaction('phrase', 'ty')));
    assert.ok(P.parseIncoming('tx', P.buildText('hello')));
    assert.ok(P.parseIncoming('hi', P.buildHello(false, false)));
  });
  await test('SlidingLimiter: gap, window and recovery', () => {
    const l = new P.SlidingLimiter(3, 1000, 100);
    assert.ok(l.allow(0));
    assert.ok(!l.allow(50), 'too soon');
    assert.ok(l.allow(150));
    assert.ok(l.allow(300));
    assert.ok(!l.allow(450), 'window full');
    assert.ok(l.allow(1001), 'first one aged out');
  });

  // ---- session: connection & handshake ----------------------------------------------------------------------
  await test('session: starts not ready; every send says offline until connected', async () => {
    const { session } = make({ typed: true });
    assert.strictEqual(session.getState().ready, false);
    assert.strictEqual(await session.sendEmoji('fire'), 'offline');
    assert.strictEqual(await session.sendPhrase('gl'), 'offline');
    assert.strictEqual(await session.sendText('hi'), 'offline');
    assert.deepStrictEqual(session.getState().messages, []);
  });
  await test('session: no transport (no backend) never throws and stays offline', async () => {
    const s = new ChatSession({ createTransport: () => null });
    s.start('g', { typed: true, muted: false, filter: true });
    assert.strictEqual(await s.sendEmoji('fire'), 'offline');
    s.setTyped(false);
    s.stop();
  });
  await test('session: a transport that throws on creation or open is contained', async () => {
    const a = new ChatSession({ createTransport: () => { throw new Error('x'); } });
    a.start('g', { typed: false, muted: false, filter: true });
    assert.strictEqual(await a.sendEmoji('fire'), 'offline');
    const b = new ChatSession({ createTransport: () => ({ open() { throw new Error('y'); }, send: async () => true, close() {} }) });
    b.start('g', { typed: false, muted: false, filter: true });
    assert.strictEqual(await b.sendEmoji('fire'), 'offline');
  });
  await test('session: on ready it says hi with its own typed choice; peer hi (not a reply) gets one reply', () => {
    const { session, tr } = make({ typed: true });
    tr.status('ready');
    assert.deepStrictEqual(tr.sent, [{ event: 'hi', payload: { v: 1, typed: true, reply: false } }]);
    tr.sent.length = 0;
    tr.deliver('hi', P.buildHello(false, false));
    assert.strictEqual(session.getState().typedPeer, false);
    assert.deepStrictEqual(tr.sent, [{ event: 'hi', payload: { v: 1, typed: true, reply: true } }]);
    tr.sent.length = 0;
    tr.deliver('hi', P.buildHello(true, true)); // a reply: no answer to a reply (no ping-pong)
    assert.strictEqual(session.getState().typedPeer, true);
    assert.deepStrictEqual(tr.sent, []);
  });
  await test('session: reconnect re-sends hi and forgets the peer choice until it answers', () => {
    const { session, tr } = ready();
    assert.strictEqual(session.getState().typedPeer, true);
    tr.status('down');
    assert.strictEqual(session.getState().ready, false);
    assert.strictEqual(session.getState().typedPeer, false);
    tr.status('ready');
    assert.deepStrictEqual(tr.kinds(), ['hi']);
  });
  await test('session: repeated "ready" without going down does not spam hi', () => {
    const { tr } = make();
    tr.status('ready');
    tr.status('ready');
    assert.deepStrictEqual(tr.kinds(), ['hi']);
  });
  await test('session: setTyped tells the peer (as a reply) and only when connected', () => {
    const { session, tr } = ready({ typed: false });
    session.setTyped(true);
    assert.strictEqual(session.getState().typedSelf, true);
    assert.deepStrictEqual(tr.sent, [{ event: 'hi', payload: { v: 1, typed: true, reply: true } }]);
    tr.sent.length = 0;
    session.setTyped(true);
    assert.deepStrictEqual(tr.sent, []);
    const x = make();
    x.session.setTyped(true); // not connected: no throw, no send
    assert.deepStrictEqual(x.tr.sent, []);
  });

  // ---- session: reactions ------------------------------------------------------------------------------------
  await test('reactions: emoji and phrase go out as ids only, animate locally and are listed', async () => {
    const { session, tr } = ready({ typed: false });
    const fx = [];
    session.onEffect((e) => fx.push(e));
    assert.strictEqual(await session.sendEmoji('fire'), 'ok');
    assert.deepStrictEqual(tr.sent[0], { event: 'rx', payload: { v: 1, k: 'e', i: 'fire' } });
    assert.strictEqual(fx[0].from, 'self');
    assert.strictEqual(fx[0].text, '🔥');
    session.getState();
    const m = session.getState().messages;
    assert.strictEqual(m.length, 1);
    assert.strictEqual(m[0].kind, 'emoji');
  });
  await test('reactions work with typed chat OFF (reactions-only default)', async () => {
    const { session, tr } = ready({ typed: false, peerTyped: false });
    assert.strictEqual(await session.sendPhrase('gl'), 'ok');
    assert.deepStrictEqual(tr.sent[0], { event: 'rx', payload: { v: 1, k: 'p', i: 'gl' } });
  });
  await test('reactions: unknown ids are never sent', async () => {
    const { session, tr } = ready();
    assert.strictEqual(await session.sendEmoji('<b>'), 'empty');
    assert.strictEqual(await session.sendPhrase('fire'), 'empty');
    assert.deepStrictEqual(tr.sent, []);
  });
  await test('reactions: outgoing rate limit (gap and window), recovers with time', async () => {
    const { session, tr, clock } = ready();
    assert.strictEqual(await session.sendEmoji('like'), 'ok');
    assert.strictEqual(await session.sendEmoji('like'), 'slow_down', 'two at the same instant');
    let ok = 1;
    for (let i = 0; i < 9; i++) {
      clock.advance(CHAT_LIMITS.outReaction.gapMs + 1); // fast but not too fast: 9 more over ~6 s
      if ((await session.sendEmoji('wow')) === 'ok') ok++;
    }
    assert.strictEqual(ok, CHAT_LIMITS.outReaction.max, 'only ' + CHAT_LIMITS.outReaction.max + ' fit in the window');
    clock.advance(CHAT_LIMITS.outReaction.windowMs + 10);
    assert.strictEqual(await session.sendEmoji('wow'), 'ok');
    assert.strictEqual(tr.sent.length, ok + 1);
  });
  await test('reactions: a failed send is marked failed and reported offline', async () => {
    const { session, tr } = ready();
    tr.sendOk = false;
    assert.strictEqual(await session.sendEmoji('gg'), 'offline');
    assert.strictEqual(session.getState().messages[0].failed, true);
  });
  await test('reactions: a send that never answers times out instead of hanging', async () => {
    const { session, tr } = ready();
    tr.sendHang = true;
    const t0 = Date.now();
    const r = await session.sendEmoji('gg');
    assert.strictEqual(r, 'offline');
    assert.ok(Date.now() - t0 >= CHAT_LIMITS.sendTimeoutMs - 100);
  });
  await test('reactions: a transport whose send throws is contained', async () => {
    const { session, tr } = ready();
    tr.sendThrows = true;
    assert.strictEqual(await session.sendEmoji('gg'), 'offline');
  });
  await test('receive: a reaction from the peer is listed and animated', () => {
    const x = ready({ typed: false });
    const { session, tr } = x;
    const fx = [];
    session.onEffect((e) => fx.push(e));
    const { clock } = x;
    tr.deliver('rx', P.buildReaction('emoji', 'heart'));
    clock.advance(1000);
    tr.deliver('rx', P.buildReaction('phrase', 'wp'));
    assert.deepStrictEqual(
      fx.map((e) => [e.from, e.kind, e.text]),
      [['peer', 'emoji', '❤️'], ['peer', 'phrase', 'Well played!']],
    );
    assert.strictEqual(session.getState().messages.length, 2);
    assert.strictEqual(session.getState().unread, 0, 'reactions never count as unread');
  });
  await test('receive: junk, wrong version and unknown ids change nothing', () => {
    const { session, tr } = ready();
    const fx = [];
    session.onEffect((e) => fx.push(e));
    for (const [e, p] of [['rx', { v: 9, k: 'e', i: 'fire' }], ['rx', { v: 1, k: 'e', i: 'nope' }], ['rx', null], ['rx', 'x'], ['tx', { v: 1, t: 3 }], ['qq', {}], ['rx', { v: 1, k: 'e', i: {} }]]) tr.deliver(e, p);
    assert.strictEqual(fx.length, 0);
    assert.strictEqual(session.getState().messages.length, 0);
  });
  await test('receive: a flood is cut off (gap + window)', () => {
    const { session, tr, clock } = ready();
    let seen = 0;
    session.onEffect(() => seen++);
    for (let i = 0; i < 50; i++) tr.deliver('rx', P.buildReaction('emoji', 'fire')); // all at the same instant
    assert.strictEqual(seen, 1);
    clock.advance(CHAT_LIMITS.inReaction.windowMs + 1);
    seen = 0;
    for (let i = 0; i < 30; i++) {
      clock.advance(CHAT_LIMITS.inReaction.gapMs + 1); // quick but spaced: 30 over ~7.5 s
      tr.deliver('rx', P.buildReaction('emoji', 'fire'));
    }
    assert.strictEqual(seen, CHAT_LIMITS.inReaction.max);
  });

  // ---- session: typed text -------------------------------------------------------------------------------------
  await test('typed: refused while the player has not turned it on', async () => {
    const { session, tr } = ready({ typed: false, peerTyped: true });
    assert.strictEqual(await session.sendText('hello'), 'typed_off');
    assert.deepStrictEqual(tr.sent, []);
  });
  await test('typed: refused while the other player has not turned it on', async () => {
    const { session, tr } = ready({ typed: true, peerTyped: false });
    assert.strictEqual(await session.sendText('hello'), 'peer_typed_off');
    assert.deepStrictEqual(tr.sent, []);
  });
  await test('typed: refused on the public fallback channel', async () => {
    const { session, tr } = ready({ secure: false });
    assert.strictEqual(session.getState().secure, false);
    assert.strictEqual(await session.sendText('hello'), 'unavailable');
    assert.deepStrictEqual(tr.sent, []);
  });
  await test('typed: when both opted in on the private channel it is sent cleaned and listed', async () => {
    const { session, tr } = ready();
    assert.strictEqual(await session.sendText('  nice​   game  https://x.io/a '), 'ok');
    assert.deepStrictEqual(tr.sent, [{ event: 'tx', payload: { v: 1, t: 'nice game [link]' } }]);
    const m = session.getState().messages;
    assert.strictEqual(m[0].text, 'nice game [link]');
    assert.strictEqual(m[0].from, 'self');
  });
  await test('typed: empty text is never sent', async () => {
    const { session, tr } = ready();
    assert.strictEqual(await session.sendText('   ​ '), 'empty');
    assert.deepStrictEqual(tr.sent, []);
  });
  await test('typed: outgoing rate limit', async () => {
    const { session, clock } = ready();
    const results = [];
    for (let i = 0; i < 10; i++) {
      results.push(await session.sendText('m' + i));
      clock.advance(CHAT_LIMITS.outText.gapMs + 1);
    }
    assert.strictEqual(results.filter((r) => r === 'ok').length, CHAT_LIMITS.outText.max);
    assert.strictEqual(results.filter((r) => r === 'slow_down').length, 10 - CHAT_LIMITS.outText.max);
  });
  await test('typed: failed send is marked and the message stays so the player can see it', async () => {
    const { session, tr } = ready();
    tr.sendOk = false;
    assert.strictEqual(await session.sendText('hi'), 'offline');
    assert.strictEqual(session.getState().messages[0].failed, true);
  });
  await test('typed receive: shown, counted unread while the panel is closed, cleared when opened', () => {
    const { session, tr, clock } = ready();
    tr.deliver('tx', P.buildText('hello there'));
    clock.advance(1000);
    tr.deliver('tx', P.buildText('you there?'));
    assert.strictEqual(session.getState().unread, 2);
    session.setPanelOpen(true);
    assert.strictEqual(session.getState().unread, 0);
    clock.advance(1000);
    tr.deliver('tx', P.buildText('while open'));
    assert.strictEqual(session.getState().unread, 0);
    session.setPanelOpen(false);
    clock.advance(1000);
    tr.deliver('tx', P.buildText('closed again'));
    assert.strictEqual(session.getState().unread, 1);
  });
  await test('typed receive: ignored when this player has not turned typed chat on', () => {
    const { session, tr } = ready({ typed: false });
    tr.deliver('tx', P.buildText('sneaky'));
    assert.strictEqual(session.getState().messages.length, 0);
    assert.strictEqual(session.getState().unread, 0);
  });
  await test('typed receive: ignored on the public fallback channel', () => {
    const { session, tr } = ready({ secure: false });
    tr.deliver('tx', P.buildText('sneaky'));
    assert.strictEqual(session.getState().messages.length, 0);
  });
  await test('typed receive: oversized and link-laden text is cleaned on arrival', () => {
    const { session, tr } = ready();
    tr.deliver('tx', { v: 1, t: 'buy at https://scam.example now ' + 'y'.repeat(1000) });
    const t = session.getState().messages[0].text;
    assert.ok(t.startsWith('buy at [link] now'));
    assert.ok(Array.from(t).length <= P.MAX_TEXT);
    assert.ok(!t.includes('scam.example'));
  });
  await test('typed receive: flood is cut off', () => {
    const { session, tr, clock } = ready();
    for (let i = 0; i < 40; i++) tr.deliver('tx', P.buildText('spam ' + i));
    assert.strictEqual(session.getState().messages.length, 1);
    for (let i = 0; i < 40; i++) {
      clock.advance(CHAT_LIMITS.inText.gapMs + 1);
      tr.deliver('tx', P.buildText('spam2 ' + i));
    }
    assert.ok(session.getState().messages.length <= CHAT_LIMITS.inText.max + 1);
  });
  await test('typed receive: profanity filter applied when on, skipped when off, a throwing filter is survived', () => {
    const upper = (s) => s.replace(/bad/g, '***');
    const a = ready({ filter: upper });
    a.tr.deliver('tx', P.buildText('a bad word'));
    assert.strictEqual(a.session.getState().messages[0].text, 'a *** word');
    a.session.setFilter(false);
    a.clock.advance(1000);
    a.tr.deliver('tx', P.buildText('a bad word'));
    assert.strictEqual(a.session.getState().messages[1].text, 'a bad word');
    const b = ready({ filter: () => { throw new Error('x'); } });
    b.tr.deliver('tx', P.buildText('still arrives'));
    assert.strictEqual(b.session.getState().messages[0].text, 'still arrives');
  });
  await test('message list is capped', () => {
    const { session, tr, clock } = ready();
    for (let i = 0; i < CHAT_LIMITS.maxMessages + 30; i++) {
      clock.advance(CHAT_LIMITS.inReaction.windowMs); // so the receive limiter never trips
      tr.deliver('rx', P.buildReaction('emoji', 'like'));
    }
    assert.strictEqual(session.getState().messages.length, CHAT_LIMITS.maxMessages);
  });

  // ---- session: mute, stop, subscribe ------------------------------------------------------------------------
  await test('mute: nothing from the peer is shown, nothing can be sent, the handshake still works', async () => {
    const { session, tr, clock } = ready({ muted: true });
    const fx = [];
    session.onEffect((e) => fx.push(e));
    tr.deliver('rx', P.buildReaction('emoji', 'fire'));
    clock.advance(1000);
    tr.deliver('tx', P.buildText('hello'));
    assert.strictEqual(fx.length, 0);
    assert.strictEqual(session.getState().messages.length, 0);
    assert.strictEqual(await session.sendEmoji('fire'), 'muted');
    assert.strictEqual(await session.sendText('hi'), 'muted');
    tr.deliver('hi', P.buildHello(false, false));
    assert.strictEqual(session.getState().typedPeer, false);
  });
  await test('mute: toggling at runtime takes effect immediately and unread resets when muting', () => {
    const { session, tr, clock } = ready();
    tr.deliver('tx', P.buildText('one'));
    assert.strictEqual(session.getState().unread, 1);
    session.setMuted(true);
    assert.strictEqual(session.getState().unread, 0);
    clock.advance(1000);
    tr.deliver('tx', P.buildText('two'));
    assert.strictEqual(session.getState().messages.length, 1);
    session.setMuted(false);
    clock.advance(1000);
    tr.deliver('tx', P.buildText('three'));
    assert.strictEqual(session.getState().messages.length, 2);
  });
  await test('stop: closes the transport, clears everything, ignores late events', async () => {
    const { session, tr } = ready();
    const fx = [];
    session.onEffect((e) => fx.push(e));
    session.stop();
    assert.strictEqual(tr.closed, true);
    assert.strictEqual(session.getState().ready, false);
    assert.deepStrictEqual(session.getState().messages, []);
    tr.deliver('rx', P.buildReaction('emoji', 'fire')); // a straggler from the dead connection
    tr.status('ready');
    assert.strictEqual(fx.length, 0);
    assert.strictEqual(session.getState().ready, false);
    assert.strictEqual(await session.sendEmoji('fire'), 'offline');
    session.stop(); // twice is fine
  });
  await test('start twice for the same game keeps one connection; a new game replaces it', () => {
    const made = [];
    const s = new ChatSession({ createTransport: (g) => { const t = new FakeTransport(); t.game = g; made.push(t); return t; } });
    s.start('a', { typed: false, muted: false, filter: true });
    s.start('a', { typed: true, muted: false, filter: true });
    assert.strictEqual(made.length, 1);
    s.start('b', { typed: false, muted: false, filter: true });
    assert.strictEqual(made.length, 2);
    assert.strictEqual(made[0].closed, true);
    assert.strictEqual(made[1].closed, false);
  });
  await test('subscribe: listeners are notified, can unsubscribe, and one that throws does not break the others', () => {
    const { session, tr } = make();
    let a = 0;
    let b = 0;
    session.subscribe(() => { throw new Error('bad listener'); });
    const unsub = session.subscribe(() => a++);
    session.subscribe(() => b++);
    tr.status('ready');
    assert.ok(a > 0 && b > 0);
    unsub();
    const before = a;
    tr.status('down');
    assert.strictEqual(a, before);
    assert.ok(b > 0);
  });
  await test('recentFromPeer: gives the last few peer messages, oldest first, for a report', () => {
    const { session, tr, clock } = ready();
    for (const w of ['one', 'two', 'three']) {
      clock.advance(1000);
      tr.deliver('tx', P.buildText(w));
    }
    assert.deepStrictEqual(session.recentFromPeer(2), ['two', 'three']);
  });

  // ---- supabase transport ---------------------------------------------------------------------------------------
  class FakeChannel {
    constructor(name, opts) {
      this.name = name;
      this.opts = opts;
      this.handlers = {};
      this.cb = null;
      this.sent = [];
      this.sendResult = 'ok';
    }
    on(type, filter, cb) {
      assert.strictEqual(type, 'broadcast');
      this.handlers[filter.event] = cb;
      return this;
    }
    subscribe(cb) {
      this.cb = cb;
      return this;
    }
    async send(m) {
      this.sent.push(m);
      return this.sendResult;
    }
  }
  function fakeClient() {
    const c = { channels: [], removed: [] };
    c.channel = (name, opts) => {
      const ch = new FakeChannel(name, opts);
      c.channels.push(ch);
      return ch;
    };
    c.removeChannel = (ch) => c.removed.push(ch);
    return c;
  }
  function openTransport() {
    const client = fakeClient();
    const t = createSupabaseChatTransport(client, 'game-9');
    const log = { status: [], events: [] };
    t.open({ onStatus: (s, sec) => log.status.push([s, sec]), onEvent: (e, p) => log.events.push([e, p]) });
    return { client, t, log };
  }
  await test('transport: joins a PRIVATE channel for the game, no echo, ack on', () => {
    const { client } = openTransport();
    const ch = client.channels[0];
    assert.strictEqual(ch.name, 'chat:game-9');
    assert.strictEqual(ch.opts.config.private, true);
    assert.deepStrictEqual(ch.opts.config.broadcast, { self: false, ack: true });
    assert.deepStrictEqual(Object.keys(ch.handlers).sort(), ['hi', 'rx', 'tx']);
  });
  await test('transport: SUBSCRIBED -> ready(secure); events are passed up; send resolves true on ok', async () => {
    const { client, t, log } = openTransport();
    const ch = client.channels[0];
    assert.strictEqual(await t.send('rx', { a: 1 }), false, 'not ready yet: not sent');
    assert.strictEqual(ch.sent.length, 0);
    ch.cb('SUBSCRIBED');
    assert.deepStrictEqual(log.status.at(-1), ['ready', true]);
    ch.handlers.rx({ event: 'rx', payload: { v: 1 } });
    assert.deepStrictEqual(log.events, [['rx', { v: 1 }]]);
    assert.strictEqual(await t.send('rx', { v: 1, k: 'e', i: 'fire' }), true);
    assert.deepStrictEqual(ch.sent[0], { type: 'broadcast', event: 'rx', payload: { v: 1, k: 'e', i: 'fire' } });
    ch.sendResult = 'timed out';
    assert.strictEqual(await t.send('rx', {}), false);
    ch.sendResult = 'error';
    assert.strictEqual(await t.send('rx', {}), false);
  });
  await test('transport: server refuses the private channel -> ONE fallback to a public channel (secure=false)', () => {
    const { client, log } = openTransport();
    const priv = client.channels[0];
    priv.cb('CHANNEL_ERROR', new Error('Unauthorized'));
    assert.strictEqual(client.removed[0], priv);
    assert.strictEqual(client.channels.length, 2);
    const pub = client.channels[1];
    assert.strictEqual(pub.name, 'chat:game-9');
    assert.strictEqual(pub.opts.config.private, undefined);
    pub.cb('SUBSCRIBED');
    assert.deepStrictEqual(log.status.at(-1), ['ready', false]);
    pub.cb('CHANNEL_ERROR'); // a later error on the public one must not create a third channel
    assert.strictEqual(client.channels.length, 2);
    assert.deepStrictEqual(log.status.at(-1), ['down', false]);
    priv.cb('SUBSCRIBED'); // late callback from the removed channel is ignored
    assert.deepStrictEqual(log.status.at(-1), ['down', false]);
  });
  await test('transport: a network timeout before joining does NOT downgrade to public (library keeps retrying)', () => {
    const { client, log } = openTransport();
    client.channels[0].cb('TIMED_OUT');
    client.channels[0].cb('CLOSED');
    assert.strictEqual(client.channels.length, 1);
    assert.deepStrictEqual(log.status.at(-1), ['connecting', true]);
    client.channels[0].cb('SUBSCRIBED');
    assert.deepStrictEqual(log.status.at(-1), ['ready', true]);
  });
  await test('transport: a drop after joining reports down, rejoin reports ready again', () => {
    const { client, log } = openTransport();
    const ch = client.channels[0];
    ch.cb('SUBSCRIBED');
    ch.cb('CLOSED');
    assert.deepStrictEqual(log.status.at(-1), ['down', true]);
    ch.cb('SUBSCRIBED');
    assert.deepStrictEqual(log.status.at(-1), ['ready', true]);
    assert.strictEqual(client.channels.length, 1);
  });
  await test('transport: close removes the channel and silences later callbacks and sends', async () => {
    const { client, t, log } = openTransport();
    const ch = client.channels[0];
    ch.cb('SUBSCRIBED');
    t.close();
    assert.strictEqual(client.removed[0], ch);
    const n = log.status.length;
    ch.cb('SUBSCRIBED');
    ch.handlers.rx({ payload: {} });
    assert.strictEqual(log.status.length, n);
    assert.strictEqual(log.events.length, 0);
    assert.strictEqual(await t.send('rx', {}), false);
    t.close();
  });
  await test('transport: removeChannel / send throwing is contained', async () => {
    const client = fakeClient();
    client.removeChannel = () => { throw new Error('x'); };
    const t = createSupabaseChatTransport(client, 'g');
    t.open({ onStatus() {}, onEvent() {} });
    client.channels[0].cb('SUBSCRIBED');
    client.channels[0].send = async () => { throw new Error('net'); };
    assert.strictEqual(await t.send('rx', {}), false);
    t.close();
  });
  await test('transport + session together: private refused -> reactions work, typed chat disabled', async () => {
    const client = fakeClient();
    const s = new ChatSession({ createTransport: (g) => createSupabaseChatTransport(client, g), clock: new Clock() });
    s.start('gx', { typed: true, muted: false, filter: true });
    client.channels[0].cb('CHANNEL_ERROR');
    client.channels[1].cb('SUBSCRIBED');
    assert.strictEqual(s.getState().ready, true);
    assert.strictEqual(s.getState().secure, false);
    assert.strictEqual(await s.sendEmoji('fire'), 'ok');
    assert.strictEqual(await s.sendText('hi'), 'unavailable');
    assert.strictEqual(client.channels[1].sent.filter((m) => m.event === 'rx').length, 1);
  });

  // ---- saved settings --------------------------------------------------------------------------------------------
  await test('prefs: defaults are reactions-only with the filter on', async () => {
    store.clear();
    assert.deepStrictEqual(await loadChatPrefs(), DEFAULT_CHAT_PREFS);
    assert.strictEqual(DEFAULT_CHAT_PREFS.typed, false);
    assert.strictEqual(DEFAULT_CHAT_PREFS.filter, true);
  });
  await test('prefs: round trip', async () => {
    store.clear();
    await saveChatPrefs({ typed: true, filter: false, muted: ['u1', 'u2'] });
    assert.deepStrictEqual(await loadChatPrefs(), { typed: true, filter: false, muted: ['u1', 'u2'] });
  });
  await test('prefs: damaged storage gives safe defaults', async () => {
    store.set('chessverse.chat.v1', '{not json');
    assert.deepStrictEqual(await loadChatPrefs(), DEFAULT_CHAT_PREFS);
    for (const raw of [null, undefined, 5, 'x', [], { typed: 'yes', filter: 0, muted: 'u1' }, { muted: [1, null, '', 'ok', {}] }]) {
      const p = sanitizeChatPrefs(raw);
      assert.strictEqual(typeof p.typed, 'boolean');
      assert.strictEqual(p.typed, false);
      assert.ok(Array.isArray(p.muted));
      assert.ok(p.muted.every((x) => typeof x === 'string' && x));
    }
    assert.deepStrictEqual(sanitizeChatPrefs({ muted: [1, null, '', 'ok', {}] }).muted, ['ok']);
  });
  await test('prefs: muted list is capped at the newest 500', () => {
    const many = Array.from({ length: 800 }, (_, i) => 'u' + i);
    const p = sanitizeChatPrefs({ muted: many });
    assert.strictEqual(p.muted.length, 500);
    assert.strictEqual(p.muted.at(-1), 'u799');
  });
  await test('prefs: a storage that throws never throws out', async () => {
    const g = fakeStorage.getItem;
    const s = fakeStorage.setItem;
    fakeStorage.getItem = async () => { throw new Error('disk'); };
    fakeStorage.setItem = async () => { throw new Error('disk'); };
    assert.deepStrictEqual(await loadChatPrefs(), DEFAULT_CHAT_PREFS);
    await saveChatPrefs({ typed: true, filter: true, muted: [] });
    fakeStorage.getItem = g;
    fakeStorage.setItem = s;
  });

  // ---- profanity filter ------------------------------------------------------------------------------------------
  await test('filter: masks swearing incl. simple look-alikes, leaves clean words and place names alone', () => {
    assert.ok(!/shit/i.test(maskProfanity('what the shit')));
    assert.ok(!/sh1t/i.test(maskProfanity('what the sh1t')));
    assert.strictEqual(maskProfanity('nice move, well played'), 'nice move, well played');
    assert.strictEqual(maskProfanity('I live in Scunthorpe'), 'I live in Scunthorpe');
    assert.strictEqual(maskProfanity('the assassin classic'), 'the assassin classic');
    assert.strictEqual(maskProfanity(''), '');
    assert.strictEqual(maskProfanity('😀😀 ok'), '😀😀 ok');
  });

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) {
    console.log('FAILED:\n  ' + failures.join('\n  '));
    process.exit(1);
  }
})();
