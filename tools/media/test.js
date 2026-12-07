// Unit tests for the live camera / voice module's logic, with a fake clock and a fake transport (no phone, no network).
//   bash tools/media/build.sh && node tools/media/test.js
const assert = require('assert');
const { QualityGovernor, backoffMs, barsFor } = require('./lib/quality');
const { encodeReaction, decodeReaction, RateLimiter } = require('./lib/reactions');
const { MediaSession, LIMITS } = require('./lib/session');
const { TokenError, VIDEO_PROFILES } = require('./lib/types');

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

// ---- fakes ---------------------------------------------------------------------------------------------------
const flush = () => new Promise((r) => setImmediate(r));
class FakeClock {
  constructor() {
    this.t = 1000;
    this.timers = [];
    this.id = 0;
  }
  now() {
    return this.t;
  }
  setTimeout(fn, ms) {
    const h = ++this.id;
    this.timers.push({ h, at: this.t + ms, fn });
    return h;
  }
  clearTimeout(h) {
    this.timers = this.timers.filter((x) => x.h !== h);
  }
  async advance(ms) {
    const end = this.t + ms;
    await flush();
    for (;;) {
      this.timers.sort((a, b) => a.at - b.at || a.h - b.h);
      const next = this.timers[0];
      if (!next || next.at > end) break;
      this.timers.shift();
      this.t = Math.max(this.t, next.at);
      next.fn();
      await flush();
    }
    this.t = end;
    await flush();
  }
}

class FakeTransport {
  constructor(opts = {}) {
    this.opts = opts;
    this.calls = [];
    this.events = null;
    this.camera = null;
    this.mic = false;
    this.watching = false;
    this.audio = false;
    this.disconnected = false;
  }
  async connect(creds, events) {
    this.calls.push(['connect', creds.token]);
    this.events = events;
    if (this.opts.connectHangs) await new Promise(() => {});
    if (this.opts.connectError) throw new Error('connect failed');
    if (this.opts.connectGate) await this.opts.connectGate;
    events.onConnected();
  }
  async disconnect() {
    this.calls.push(['disconnect']);
    this.disconnected = true;
  }
  async setCamera(on, profile) {
    this.calls.push(['camera', on, on ? profile.width : null]);
    if (this.opts.cameraError) throw new Error('camera busy');
    this.camera = on ? profile : null;
  }
  async setMicrophone(on) {
    this.calls.push(['mic', on]);
    this.mic = on;
  }
  async setWatching(on) {
    this.calls.push(['watch', on]);
    this.watching = on;
  }
  setRemoteAudioMuted(m) {
    this.calls.push(['remoteMute', m]);
  }
  async sendReaction(id) {
    this.calls.push(['react', id]);
  }
  async startAudio() {
    this.calls.push(['audioOn']);
    this.audio = true;
  }
  async stopAudio() {
    this.calls.push(['audioOff']);
    this.audio = false;
  }
  getVideo() {
    return null;
  }
}

function perms(initial = {}) {
  const state = { camera: 'undetermined', microphone: 'undetermined', ...initial };
  const api = {
    requests: [],
    settingsOpened: 0,
    nextAnswer: { camera: 'granted', microphone: 'granted' },
    async check(kind) {
      return state[kind];
    },
    async request(kind) {
      api.requests.push(kind);
      state[kind] = api.nextAnswer[kind];
      return state[kind];
    },
    async openSettings() {
      api.settingsOpened++;
    },
    state,
  };
  return api;
}

function make(opts = {}) {
  const clock = new FakeClock();
  const transports = [];
  const tokens = [];
  const p = opts.perms ?? perms();
  const session = new MediaSession({
    configured: opts.configured ?? true,
    clock,
    random: () => 0.5, // jitter factor exactly 1.0
    permissions: p,
    createTransport: () => {
      if (opts.noTransport) return null;
      const t = new FakeTransport(opts.transport && opts.transport(transports.length));
      transports.push(t);
      return t;
    },
    getToken: async (gameId) => {
      tokens.push(gameId);
      if (opts.tokenError) {
        const e = opts.tokenError(tokens.length);
        if (e) throw e;
      }
      return { token: 'tok' + tokens.length, url: 'wss://example.test' };
    },
  });
  return { clock, session, transports, tokens, perms: p };
}

async function connected(opts) {
  const h = make(opts);
  h.session.start('game-1');
  await h.clock.advance(LIMITS.startDelayMs + 10);
  return h;
}

(async () => {
  console.log('quality guard');
  await test('barsFor maps qualities', () => {
    assert.strictEqual(barsFor('excellent'), 3);
    assert.strictEqual(barsFor('good'), 2);
    assert.strictEqual(barsFor('poor'), 1);
    assert.strictEqual(barsFor('lost'), 0);
    assert.strictEqual(barsFor('unknown'), null);
  });
  await test('poor for 4 s steps normal -> low, 8 s more -> off', () => {
    const g = new QualityGovernor();
    let t = 0;
    assert.strictEqual(g.feed('good', t), 'normal');
    for (t = 1000; t <= 3000; t += 1000) assert.strictEqual(g.feed('poor', t), 'normal');
    assert.strictEqual(g.feed('poor', 5000), 'low'); // bad since 1000 -> 4000 ms
    assert.strictEqual(g.feed('poor', 12000), 'low');
    assert.strictEqual(g.feed('poor', 13500), 'off');
  });
  await test('a short dip does not change anything', () => {
    const g = new QualityGovernor();
    g.feed('poor', 0);
    g.feed('poor', 2000);
    assert.strictEqual(g.feed('good', 3000), 'normal');
    assert.strictEqual(g.feed('poor', 4000), 'normal');
  });
  await test('lost for 2.5 s goes straight to audio only', () => {
    const g = new QualityGovernor();
    g.feed('lost', 0);
    assert.strictEqual(g.feed('lost', 2000), 'normal');
    assert.strictEqual(g.feed('lost', 2600), 'off');
  });
  await test('recovers one step per calm stretch (15 s), not instantly', () => {
    const g = new QualityGovernor();
    g.feed('lost', 0);
    g.feed('lost', 3000);
    assert.strictEqual(g.current(), 'off');
    g.feed('good', 4000);
    assert.strictEqual(g.feed('good', 10000), 'off');
    assert.strictEqual(g.feed('good', 19500), 'low');
    assert.strictEqual(g.feed('good', 30000), 'low');
    assert.strictEqual(g.feed('excellent', 35000), 'normal');
  });
  await test('flapping makes recovery wait longer; one bad episode does not', () => {
    const g = new QualityGovernor();
    g.feed('lost', 0);
    g.feed('lost', 3000); // off
    g.feed('good', 3001);
    assert.strictEqual(g.feed('good', 18100), 'low'); // first recovery: base 15 s
    g.feed('lost', 19000);
    assert.strictEqual(g.feed('lost', 22000), 'off'); // fell again soon after climbing: a flap
    g.feed('good', 22001);
    assert.strictEqual(g.feed('good', 22001 + 16000), 'off', 'now waits 30 s');
    assert.strictEqual(g.feed('good', 22001 + 31000), 'low');
  });
  await test('ceiling (battery saver) caps the tier', () => {
    const g = new QualityGovernor();
    g.setCeiling('low');
    assert.strictEqual(g.feed('excellent', 0), 'low');
    g.setCeiling('normal');
    assert.strictEqual(g.current(), 'normal');
  });
  await test('backoff doubles, caps at 30 s, jitters +-25%', () => {
    assert.strictEqual(backoffMs(1, () => 0.5), 1000);
    assert.strictEqual(backoffMs(2, () => 0.5), 2000);
    assert.strictEqual(backoffMs(3, () => 0.5), 4000);
    assert.strictEqual(backoffMs(9, () => 0.5), 30000);
    assert.strictEqual(backoffMs(1, () => 0), 750);
    assert.strictEqual(backoffMs(1, () => 1), 1250);
  });

  console.log('reactions');
  await test('only known reaction ids decode', () => {
    assert.strictEqual(decodeReaction(encodeReaction('gg')), 'gg');
    assert.strictEqual(decodeReaction('r:hello world'), null);
    assert.strictEqual(decodeReaction('hello'), null);
    assert.strictEqual(decodeReaction('r:'), null);
    assert.strictEqual(decodeReaction(undefined), null);
  });
  await test('rate limiter allows one per gap', () => {
    const r = new RateLimiter(1000);
    assert.ok(r.allow(0));
    assert.ok(!r.allow(500));
    assert.ok(r.allow(1500));
  });

  console.log('session: connecting');
  await test('nothing connects until the start delay, then it connects once', async () => {
    const h = make();
    h.session.start('game-1');
    assert.strictEqual(h.session.getState().phase, 'idle');
    assert.strictEqual(h.tokens.length, 0);
    await h.clock.advance(LIMITS.startDelayMs - 100);
    assert.strictEqual(h.tokens.length, 0);
    await h.clock.advance(200);
    assert.strictEqual(h.session.getState().phase, 'connected');
    assert.strictEqual(h.tokens.length, 1);
    assert.strictEqual(h.transports.length, 1);
    assert.strictEqual(h.session.getState().ready, true);
  });
  await test('start() with the same game twice does not connect twice', async () => {
    const h = make();
    h.session.start('game-1');
    h.session.start('game-1');
    await h.clock.advance(5000);
    assert.strictEqual(h.tokens.length, 1);
  });
  await test('no transport in this build -> unavailable (not_built), nothing else happens', async () => {
    const h = make({ noTransport: true });
    h.session.start('g');
    await h.clock.advance(5000);
    const s = h.session.getState();
    assert.strictEqual(s.phase, 'unavailable');
    assert.strictEqual(s.unavailableReason, 'not_built');
    assert.strictEqual(s.ready, false);
    assert.strictEqual(h.tokens.length, 0);
  });
  await test('not configured -> unavailable without any work', async () => {
    const h = make({ configured: false });
    h.session.start('g');
    await h.clock.advance(5000);
    assert.strictEqual(h.session.getState().phase, 'unavailable');
    assert.strictEqual(h.transports.length, 0);
  });
  await test('token 404 (function not deployed) -> unavailable/not_configured, no retries', async () => {
    const h = make({ tokenError: () => new TokenError('nf', 404, false) });
    h.session.start('g');
    await h.clock.advance(60000);
    const s = h.session.getState();
    assert.strictEqual(s.phase, 'unavailable');
    assert.strictEqual(s.unavailableReason, 'not_configured');
    assert.strictEqual(h.tokens.length, 1);
  });
  await test('token 403 (not a player) -> unavailable/server, no retries', async () => {
    const h = make({ tokenError: () => new TokenError('no', 403, false) });
    h.session.start('g');
    await h.clock.advance(60000);
    assert.strictEqual(h.session.getState().unavailableReason, 'server');
    assert.strictEqual(h.tokens.length, 1);
  });
  await test('network failures retry with backoff, then connect', async () => {
    const h = make({ tokenError: (n) => (n < 3 ? new TokenError('net', 0, true) : null) });
    h.session.start('g');
    await h.clock.advance(LIMITS.startDelayMs + 10);
    assert.strictEqual(h.tokens.length, 1);
    assert.strictEqual(h.session.getState().phase, 'reconnecting');
    await h.clock.advance(1000); // backoff(1)
    assert.strictEqual(h.tokens.length, 2);
    await h.clock.advance(1900);
    assert.strictEqual(h.tokens.length, 2); // backoff(2) = 2000
    await h.clock.advance(200);
    assert.strictEqual(h.tokens.length, 3);
    assert.strictEqual(h.session.getState().phase, 'connected');
  });
  await test('gives up after maxAttempts, shows a notice, and retry() starts over', async () => {
    let fail = true;
    const h = make({ tokenError: () => (fail ? new TokenError('net', 0, true) : null) });
    h.session.start('g');
    await h.clock.advance(10 * 60 * 1000);
    const s = h.session.getState();
    assert.strictEqual(s.phase, 'idle');
    assert.ok(/try again/i.test(s.notice || ''));
    const used = h.tokens.length;
    assert.strictEqual(used, LIMITS.maxAttempts + 1);
    await h.clock.advance(10 * 60 * 1000);
    assert.strictEqual(h.tokens.length, used); // really stopped
    fail = false;
    h.session.retry();
    await h.clock.advance(100);
    assert.strictEqual(h.session.getState().phase, 'connected');
  });
  await test('a connect that hangs is abandoned after the timeout and retried', async () => {
    const h = make({ transport: (n) => (n === 0 ? { connectHangs: true } : {}) });
    h.session.start('g');
    await h.clock.advance(LIMITS.startDelayMs + LIMITS.connectTimeoutMs + 100);
    assert.strictEqual(h.session.getState().phase, 'reconnecting');
    await h.clock.advance(1500);
    assert.strictEqual(h.session.getState().phase, 'connected');
    assert.strictEqual(h.transports.length, 2);
    assert.ok(h.transports[0].disconnected);
  });
  await test('offline: waits, and connects as soon as the network is back', async () => {
    const h = make();
    h.session.setOnline(false);
    h.session.start('g');
    await h.clock.advance(20000);
    assert.strictEqual(h.tokens.length, 0);
    h.session.setOnline(true);
    await h.clock.advance(50);
    assert.strictEqual(h.session.getState().phase, 'connected');
  });
  await test('stop() while connecting: late results are ignored and nothing is left connected', async () => {
    let release;
    const gate = new Promise((r) => (release = r));
    const h = make({ transport: () => ({ connectGate: gate }) });
    h.session.start('g');
    await h.clock.advance(LIMITS.startDelayMs + 10);
    assert.strictEqual(h.session.getState().phase, 'connecting');
    h.session.stop();
    release();
    await h.clock.advance(1000);
    assert.strictEqual(h.session.getState().phase, 'ended');
    assert.ok(h.transports[0].disconnected);
  });
  await test('transport drop -> reconnects with a FRESH token and restores the camera', async () => {
    const h = await connected();
    await h.session.toggle('camera');
    await h.session.confirmRationale('camera');
    await h.clock.advance(100);
    assert.strictEqual(h.session.getState().cameraLive, true);
    h.transports[0].events.onDisconnected({ permanent: false, reason: 'network' });
    await h.clock.advance(50);
    assert.strictEqual(h.session.getState().cameraLive, false);
    assert.strictEqual(h.session.getState().wantCamera, true);
    await h.clock.advance(1100);
    assert.strictEqual(h.tokens.length, 2);
    assert.strictEqual(h.session.getState().phase, 'connected');
    await h.clock.advance(100);
    assert.strictEqual(h.session.getState().cameraLive, true);
    assert.strictEqual(h.transports[1].camera.width, VIDEO_PROFILES.normal.width);
  });
  await test('a permanent drop (opened on another device) does not fight back', async () => {
    const h = await connected();
    h.transports[0].events.onDisconnected({ permanent: true, reason: 'duplicate' });
    await h.clock.advance(120000);
    assert.strictEqual(h.tokens.length, 1);
    assert.strictEqual(h.session.getState().phase, 'idle');
  });
  await test('transport reporting reconnecting/reconnected updates the phase', async () => {
    const h = await connected();
    h.transports[0].events.onReconnecting();
    assert.strictEqual(h.session.getState().phase, 'reconnecting');
    h.transports[0].events.onReconnected();
    await h.clock.advance(10);
    assert.strictEqual(h.session.getState().phase, 'connected');
  });

  await test('a dropped link replaces any passing note', async () => {
    const h = await connected();
    await h.session.setWatching(true);
    h.session.setBlocked(true, true);
    assert.ok(h.session.getState().notice, 'block feedback shown');
    h.transports[0].events.onReconnecting();
    assert.strictEqual(h.session.getState().phase, 'reconnecting');
    assert.strictEqual(h.session.getState().notice, null);
  });
  await test('blocking announces itself only when asked (never at start-up)', async () => {
    const h = await connected();
    h.session.setBlocked(true);
    assert.strictEqual(h.session.getState().notice, null, 'restoring a stored block is silent');
    h.session.setBlocked(false, true);
    assert.ok(/Unblocked/.test(h.session.getState().notice), 'unblock is announced');
  });

  console.log('session: permissions');
  await test('first tap asks for the why-screen, nothing prompts by itself', async () => {
    const h = await connected();
    const r = await h.session.toggle('camera');
    assert.strictEqual(r.status, 'needs_rationale');
    assert.strictEqual(h.perms.requests.length, 0);
    assert.strictEqual(h.session.getState().wantCamera, false);
  });
  await test('Continue -> system prompt -> granted -> camera goes live (and only the camera)', async () => {
    const h = await connected();
    await h.session.toggle('camera');
    const r = await h.session.confirmRationale('camera');
    assert.strictEqual(r.status, 'done');
    await h.clock.advance(50);
    assert.deepStrictEqual(h.perms.requests, ['camera']);
    const s = h.session.getState();
    assert.strictEqual(s.cameraLive, true);
    assert.strictEqual(s.micLive, false);
    assert.strictEqual(s.permission.camera, 'granted');
  });
  await test('camera and microphone are separate: mic alone works, voice-only', async () => {
    const h = await connected();
    await h.session.toggle('microphone');
    await h.session.confirmRationale('microphone');
    await h.clock.advance(50);
    const s = h.session.getState();
    assert.strictEqual(s.micLive, true);
    assert.strictEqual(s.cameraLive, false);
    assert.deepStrictEqual(h.perms.requests, ['microphone']);
    assert.ok(h.transports[0].audio, 'audio session starts only when the mic is on');
  });
  await test('"Not now" is remembered for the rest of the game; no second nag', async () => {
    const h = await connected();
    await h.session.toggle('camera');
    h.session.declineRationale('camera');
    const r = await h.session.toggle('camera');
    assert.strictEqual(r.status, 'declined');
    assert.strictEqual(h.perms.requests.length, 0);
    assert.ok(/stays off/i.test(h.session.getState().notice));
  });
  await test('system "Deny" -> declined, game unaffected, can ask again next game', async () => {
    const h = await connected();
    h.perms.nextAnswer.camera = 'denied';
    await h.session.toggle('camera');
    const r = await h.session.confirmRationale('camera');
    assert.strictEqual(r.status, 'declined');
    assert.strictEqual(h.session.getState().wantCamera, false);
    assert.strictEqual((await h.session.toggle('camera')).status, 'declined'); // same game: no re-ask
    h.session.stop();
    h.session.start('game-2');
    await h.clock.advance(LIMITS.startDelayMs + 10);
    assert.strictEqual((await h.session.toggle('camera')).status, 'needs_rationale'); // new game
  });
  await test('blocked in system settings -> offers Settings instead of a prompt', async () => {
    const h = await connected({ perms: perms({ camera: 'blocked' }) });
    const r = await h.session.toggle('camera');
    assert.strictEqual(r.status, 'needs_settings');
    await h.session.openSettings();
    assert.strictEqual(h.perms.settingsOpened, 1);
    assert.strictEqual(h.perms.requests.length, 0);
  });
  await test('"Don\'t ask again" at the system prompt -> needs_settings', async () => {
    const h = await connected();
    h.perms.nextAnswer.microphone = 'blocked';
    await h.session.toggle('microphone');
    const r = await h.session.confirmRationale('microphone');
    assert.strictEqual(r.status, 'needs_settings');
  });
  await test('already granted -> turns on immediately without any dialog', async () => {
    const h = await connected({ perms: perms({ camera: 'granted' }) });
    const r = await h.session.toggle('camera');
    assert.strictEqual(r.status, 'done');
    await h.clock.advance(50);
    assert.strictEqual(h.session.getState().cameraLive, true);
    assert.strictEqual(h.perms.requests.length, 0);
  });
  await test('toggling again turns it off', async () => {
    const h = await connected({ perms: perms({ camera: 'granted' }) });
    await h.session.toggle('camera');
    await h.clock.advance(50);
    await h.session.toggle('camera');
    await h.clock.advance(50);
    assert.strictEqual(h.session.getState().cameraLive, false);
    assert.strictEqual(h.transports[0].camera, null);
  });
  await test('permission revoked in Settings while away -> camera stays off when we come back', async () => {
    const h = await connected({ perms: perms({ camera: 'granted' }) });
    await h.session.toggle('camera');
    await h.clock.advance(50);
    h.session.setForeground(false);
    h.perms.state.camera = 'blocked';
    h.session.setForeground(true);
    await h.clock.advance(200);
    assert.strictEqual(h.session.getState().wantCamera, false);
    assert.strictEqual(h.session.getState().cameraLive, false);
  });

  console.log('session: weak internet');
  await test('video steps down normal -> low -> audio only; mic and game untouched; then recovers', async () => {
    const h = await connected({ perms: perms({ camera: 'granted', microphone: 'granted' }) });
    await h.session.toggle('camera');
    await h.session.toggle('microphone');
    await h.clock.advance(100);
    const ev = h.transports[0].events;
    assert.strictEqual(h.transports[0].camera.width, 320);
    ev.onQuality('poor');
    await h.clock.advance(5500); // 4 s of poor, checked once a second
    assert.strictEqual(h.session.getState().tier, 'low');
    assert.strictEqual(h.transports[0].camera.width, VIDEO_PROFILES.low.width);
    assert.ok(/lowering video/i.test(h.session.getState().notice));
    await h.clock.advance(9500);
    assert.strictEqual(h.session.getState().tier, 'off');
    assert.strictEqual(h.session.getState().cameraLive, false);
    assert.strictEqual(h.session.getState().micLive, true, 'voice keeps going');
    assert.strictEqual(h.session.getState().wantCamera, true, 'still wanted: comes back by itself');
    assert.ok(/video paused/i.test(h.session.getState().notice));
    ev.onQuality('good');
    await h.clock.advance(16500);
    assert.strictEqual(h.session.getState().tier, 'low');
    assert.strictEqual(h.session.getState().cameraLive, true);
    await h.clock.advance(16000);
    assert.strictEqual(h.session.getState().tier, 'normal');
    assert.strictEqual(h.transports[0].camera.width, 320);
    assert.strictEqual(h.session.getState().bars, 2);
  });
  await test('battery saver caps video at low from the start', async () => {
    const h = await connected({ perms: perms({ camera: 'granted' }) });
    h.session.setPowerSaver(true);
    await h.session.toggle('camera');
    await h.clock.advance(100);
    assert.strictEqual(h.transports[0].camera.width, VIDEO_PROFILES.low.width);
  });
  await test('bars follow the reported quality', async () => {
    const h = await connected();
    h.transports[0].events.onQuality('excellent');
    assert.strictEqual(h.session.getState().bars, 3);
    h.transports[0].events.onQuality('lost');
    assert.strictEqual(h.session.getState().bars, 0);
    h.transports[0].events.onQuality('unknown');
    assert.strictEqual(h.session.getState().bars, 0);
  });
  await test('no quality timer runs while the camera is not in use', async () => {
    const h = await connected();
    await h.clock.advance(100);
    const pending = h.clock.timers.length;
    await h.clock.advance(60000);
    assert.ok(h.clock.timers.length <= pending, 'idle session schedules nothing recurring');
  });

  console.log('session: faults never reach the game');
  await test('camera that fails to start -> turned off with a note, session stays connected', async () => {
    const h = await connected({ perms: perms({ camera: 'granted' }), transport: () => ({ cameraError: true }) });
    await h.session.toggle('camera');
    await h.clock.advance(100);
    const s = h.session.getState();
    assert.strictEqual(s.cameraLive, false);
    assert.strictEqual(s.wantCamera, false);
    assert.strictEqual(s.phase, 'connected');
    assert.ok(/camera/i.test(s.notice));
  });
  await test('OS stops the camera behind our back -> we do not fight it', async () => {
    const h = await connected({ perms: perms({ camera: 'granted' }) });
    await h.session.toggle('camera');
    await h.clock.advance(100);
    h.transports[0].events.onLocalMedia(false, false);
    await h.clock.advance(1000);
    const s = h.session.getState();
    assert.strictEqual(s.wantCamera, false);
    assert.strictEqual(s.cameraLive, false);
    assert.strictEqual(h.transports[0].calls.filter((c) => c[0] === 'camera' && c[1] === true).length, 1);
  });
  await test('a throwing subscriber cannot break the session', async () => {
    const h = make();
    h.session.subscribe(() => {
      throw new Error('boom');
    });
    h.session.start('g');
    await h.clock.advance(5000);
    assert.strictEqual(h.session.getState().phase, 'connected');
  });
  await test('every public method resolves even if the transport throws everywhere', async () => {
    const h = await connected({ perms: perms({ camera: 'granted', microphone: 'granted' }) });
    const t = h.transports[0];
    for (const k of ['setCamera', 'setMicrophone', 'setWatching', 'sendReaction', 'startAudio', 'stopAudio']) {
      t[k] = async () => {
        throw new Error('native crash');
      };
    }
    t.setRemoteAudioMuted = () => {
      throw new Error('native crash');
    };
    await h.session.toggle('camera');
    await h.session.toggle('microphone');
    await h.session.setWatching(true);
    h.session.setRemoteAudioMuted(true);
    await h.session.sendReaction('gg');
    await h.clock.advance(1000);
    h.session.stop();
    assert.strictEqual(h.session.getState().phase, 'ended');
  });

  console.log('session: background, opponent, reactions');
  await test('background: capture stops at once; leaves the room after 25 s; comes back and restores', async () => {
    const h = await connected({ perms: perms({ camera: 'granted', microphone: 'granted' }) });
    await h.session.toggle('camera');
    await h.session.toggle('microphone');
    await h.clock.advance(100);
    assert.ok(h.session.getState().cameraLive && h.session.getState().micLive);
    h.session.setForeground(false);
    await h.clock.advance(100);
    assert.strictEqual(h.session.getState().cameraLive, false);
    assert.strictEqual(h.session.getState().micLive, false);
    assert.strictEqual(h.transports[0].audio, false);
    assert.strictEqual(h.transports[0].disconnected, false, 'a quick glance away keeps the room');
    await h.clock.advance(LIMITS.backgroundDisconnectMs + 100);
    assert.ok(h.transports[0].disconnected, 'a long absence leaves the room');
    h.session.setForeground(true);
    await h.clock.advance(300);
    const s = h.session.getState();
    assert.strictEqual(s.phase, 'connected');
    assert.strictEqual(s.cameraLive, true);
    assert.strictEqual(s.micLive, true);
    assert.strictEqual(h.tokens.length, 2);
  });
  await test('quick glance away and back: same connection, capture resumes', async () => {
    const h = await connected({ perms: perms({ camera: 'granted' }) });
    await h.session.toggle('camera');
    await h.clock.advance(100);
    h.session.setForeground(false);
    await h.clock.advance(3000);
    h.session.setForeground(true);
    await h.clock.advance(300);
    assert.strictEqual(h.tokens.length, 1);
    assert.strictEqual(h.session.getState().cameraLive, true);
  });
  await test('watching is opt-in, starts the audio session, and is refused for a blocked opponent', async () => {
    const h = await connected();
    assert.strictEqual(h.session.getState().watching, false);
    await h.session.setWatching(true);
    await h.clock.advance(50);
    assert.strictEqual(h.transports[0].watching, true);
    assert.ok(h.transports[0].audio);
    await h.session.setWatching(false);
    await h.clock.advance(50);
    assert.strictEqual(h.transports[0].audio, false, 'audio session released');
    h.session.setBlocked(true);
    await h.session.setWatching(true);
    assert.strictEqual(h.session.getState().watching, false);
  });
  await test('opponent presence is reflected; reactions are rate-limited both ways', async () => {
    const h = await connected();
    const ev = h.transports[0].events;
    ev.onRemote({ present: true, cameraOn: true, micOn: false, speaking: false });
    assert.strictEqual(h.session.getState().remote.cameraOn, true);
    ev.onReaction('wow');
    assert.strictEqual(h.session.getState().reaction.id, 'wow');
    ev.onReaction('gg'); // same second: dropped
    assert.strictEqual(h.session.getState().reaction.id, 'wow');
    await h.clock.advance(1500);
    ev.onReaction('gg');
    assert.strictEqual(h.session.getState().reaction.id, 'gg');
    await h.session.sendReaction('like');
    await h.session.sendReaction('clap'); // too soon: not sent
    const sent = h.transports[0].calls.filter((c) => c[0] === 'react');
    assert.strictEqual(sent.length, 1);
  });
  await test('reactions still show locally when not connected and never throw', async () => {
    const h = make();
    h.session.start('g');
    await h.session.sendReaction('like');
    assert.strictEqual(h.session.getState().reaction.id, 'like');
  });
  await test('standby off leaves the room and drops everything; on again reconnects', async () => {
    const h = await connected({ perms: perms({ camera: 'granted' }) });
    await h.session.toggle('camera');
    await h.clock.advance(100);
    h.session.setStandby(false);
    await h.clock.advance(100);
    const s = h.session.getState();
    assert.strictEqual(s.phase, 'idle');
    assert.strictEqual(s.wantCamera, false);
    assert.ok(h.transports[0].disconnected);
    assert.strictEqual((await h.session.toggle('camera')).status, 'unavailable');
    h.session.setStandby(true);
    await h.clock.advance(100);
    assert.strictEqual(h.session.getState().phase, 'connected');
  });
  await test('starting with standby off never touches the network', async () => {
    const h = make();
    h.session.start('g', { standby: false });
    await h.clock.advance(60000);
    assert.strictEqual(h.tokens.length, 0);
    assert.strictEqual(h.transports.length, 0);
  });
  await test('game ends -> stop() releases camera, mic, audio and the room', async () => {
    const h = await connected({ perms: perms({ camera: 'granted', microphone: 'granted' }) });
    await h.session.toggle('camera');
    await h.session.toggle('microphone');
    await h.clock.advance(100);
    h.session.stop();
    await h.clock.advance(100);
    assert.ok(h.transports[0].disconnected);
    assert.strictEqual(h.session.getState().phase, 'ended');
    assert.strictEqual(h.session.getState().cameraLive, false);
    assert.strictEqual(h.clock.timers.length, 0, 'no timers left behind');
  });

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) {
    console.log('Failed: ' + failures.join('; '));
    process.exit(1);
  }
})();
