// Tests the LiveKit adapter (lib/media/transport.native.ts) against a fake LiveKit, so the event translation, the
// "nothing is received until the viewer asks" rule, and the fall-back when the libraries are missing are verified
// without a phone.   bash tools/media/build.sh && node tools/media/transport_test.js
const assert = require('assert');
const Module = require('module');
const { EventEmitter } = require('events');

const RoomEvent = {};
for (const n of ['Reconnecting', 'Reconnected', 'Disconnected', 'ConnectionQualityChanged', 'ParticipantConnected', 'ParticipantDisconnected', 'TrackPublished', 'TrackUnpublished', 'ActiveSpeakersChanged', 'TrackMuted', 'TrackUnmuted', 'TrackSubscribed', 'TrackUnsubscribed', 'LocalTrackPublished', 'LocalTrackUnpublished', 'MediaDevicesError', 'DataReceived']) RoomEvent[n] = n;
const Track = { Source: { Camera: 'camera', Microphone: 'microphone', ScreenShare: 'screen_share' } };

let lastRoom = null;
class FakeRoom extends EventEmitter {
  constructor(opts) {
    super();
    this.opts = opts;
    this.remoteParticipants = new Map();
    this.calls = [];
    this.localParticipant = {
      isLocal: true,
      isCameraEnabled: false,
      isMicrophoneEnabled: false,
      getTrackPublication: () => undefined,
      setCameraEnabled: async (on, capture, publish) => {
        this.calls.push(['cam', on, capture, publish]);
        this.localParticipant.isCameraEnabled = on;
      },
      setMicrophoneEnabled: async (on) => {
        this.calls.push(['mic', on]);
        this.localParticipant.isMicrophoneEnabled = on;
      },
      publishData: async (data, o) => this.calls.push(['data', Buffer.from(data).toString(), o]),
    };
    lastRoom = this;
  }
  async connect(url, token, o) {
    this.calls.push(['connect', url, token, o]);
  }
  async disconnect(stop) {
    this.calls.push(['disconnect', stop]);
  }
  removeAllListeners() {
    this.calls.push(['removeAll']);
    return super.removeAllListeners();
  }
}
const audioCalls = [];
const fakeClient = { Room: FakeRoom, RoomEvent, Track, AudioPresets: { speech: { maxBitrate: 24000 } } };
const fakeRn = {
  registerGlobals: () => audioCalls.push('registerGlobals'),
  AudioSession: { startAudioSession: async () => audioCalls.push('start'), stopAudioSession: async () => audioCalls.push('stop') },
  VideoTrack: function VideoTrack() {},
};

let present = true;
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'react-native') return { Platform: { OS: 'android' } };
  if (request === '@livekit/react-native' || request === 'livekit-client') {
    if (!present) throw new Error('Cannot find module ' + request);
    return request === 'livekit-client' ? fakeClient : fakeRn;
  }
  return origLoad.apply(this, arguments);
};

const path = require('path');
function freshAdapter() {
  const p = path.resolve(__dirname, 'lib/transport.native.js');
  delete require.cache[p];
  return require(p);
}

function pub(source, o = {}) {
  const p = {
    source,
    kind: source === 'microphone' ? 'audio' : 'video',
    isMuted: false,
    isSubscribed: false,
    track: null,
    trackSid: 'sid-' + source,
    subscribeCalls: [],
    setSubscribed(v) {
      this.subscribeCalls.push(v);
      this.isSubscribed = v;
      this.track = v ? { enabled: true } : null;
    },
    setEnabled() {},
    ...o,
  };
  return p;
}
function remote(pubs) {
  const p = {
    isLocal: false,
    isSpeaking: false,
    trackPublications: new Map(pubs.map((x) => [x.source, x])),
    getTrackPublication(src) {
      return this.trackPublications.get(src);
    },
  };
  return p;
}
function recorder() {
  const log = [];
  const ev = {};
  for (const n of ['onConnected', 'onReconnecting', 'onReconnected', 'onDisconnected', 'onQuality', 'onRemote', 'onReaction', 'onVideoChanged', 'onLocalMedia']) ev[n] = (...a) => log.push([n, ...a]);
  return { ev, log };
}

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

(async () => {
  await test('libraries missing (Expo Go) -> createTransport() returns null, never throws', () => {
    present = false;
    const { createTransport } = freshAdapter();
    assert.strictEqual(createTransport(), null);
    present = true;
  });
  await test('libraries present -> registerGlobals once, transport returned', () => {
    audioCalls.length = 0;
    const { createTransport } = freshAdapter();
    assert.ok(createTransport());
    assert.ok(createTransport());
    assert.deepStrictEqual(audioCalls, ['registerGlobals']);
  });

  const { createTransport } = freshAdapter();

  await test('connect: autoSubscribe is OFF, small-video publish defaults, listeners attached', async () => {
    const t = createTransport();
    const { ev, log } = recorder();
    await t.connect({ url: 'wss://x.test', token: 'jwt' }, ev);
    const connectCall = lastRoom.calls.find((c) => c[0] === 'connect');
    assert.deepStrictEqual(connectCall.slice(1, 3), ['wss://x.test', 'jwt']);
    assert.strictEqual(connectCall[3].autoSubscribe, false);
    assert.strictEqual(lastRoom.opts.adaptiveStream, true);
    assert.strictEqual(lastRoom.opts.dynacast, true);
    assert.strictEqual(lastRoom.opts.publishDefaults.simulcast, false);
    assert.strictEqual(lastRoom.opts.publishDefaults.dtx, true);
    assert.strictEqual(lastRoom.opts.publishDefaults.red, true);
    assert.strictEqual(lastRoom.opts.publishDefaults.audioPreset.maxBitrate, 24000);
    assert.ok(log.some((l) => l[0] === 'onConnected'));
  });

  await test('opponent turning on camera is REPORTED but not downloaded until the viewer watches', async () => {
    const t = createTransport();
    const { ev, log } = recorder();
    await t.connect({ url: 'u', token: 't' }, ev);
    const cam = pub('camera');
    const mic = pub('microphone');
    const screen = pub('screen_share');
    const opp = remote([cam, mic, screen]);
    lastRoom.remoteParticipants.set('opp', opp);
    lastRoom.emit('participantConnected', opp);
    // (RoomEvent constants equal their names in this fake)
    lastRoom.emit('ParticipantConnected', opp);
    const last = log.filter((l) => l[0] === 'onRemote').pop()[1];
    assert.deepStrictEqual({ p: last.present, c: last.cameraOn, m: last.micOn }, { p: true, c: true, m: true });
    assert.deepStrictEqual([cam.subscribeCalls, mic.subscribeCalls], [[], []], 'nothing subscribed yet');
    await t.setWatching(true);
    assert.deepStrictEqual(cam.subscribeCalls, [true]);
    assert.deepStrictEqual(mic.subscribeCalls, [true]);
    assert.deepStrictEqual(screen.subscribeCalls, [], 'never screen share');
    await t.setWatching(false);
    assert.deepStrictEqual(cam.subscribeCalls, [true, false]);
  });

  await test('a camera published AFTER the viewer chose to watch is picked up; before, it is not', async () => {
    const t = createTransport();
    const { ev } = recorder();
    await t.connect({ url: 'u', token: 't' }, ev);
    const opp = remote([]);
    lastRoom.remoteParticipants.set('opp', opp);
    const late = pub('camera');
    lastRoom.emit('TrackPublished', late, opp);
    assert.deepStrictEqual(late.subscribeCalls, []);
    await t.setWatching(true);
    const late2 = pub('microphone');
    lastRoom.emit('TrackPublished', late2, opp);
    assert.deepStrictEqual(late2.subscribeCalls, [true]);
  });

  await test('quality is taken from OUR link only', async () => {
    const t = createTransport();
    const { ev, log } = recorder();
    await t.connect({ url: 'u', token: 't' }, ev);
    lastRoom.emit('ConnectionQualityChanged', 'poor', lastRoom.localParticipant);
    lastRoom.emit('ConnectionQualityChanged', 'excellent', { isLocal: false });
    assert.deepStrictEqual(log.filter((l) => l[0] === 'onQuality'), [['onQuality', 'poor']]);
  });

  await test('disconnect reasons: kicked/duplicate/closed are permanent, network-ish are not', async () => {
    const t = createTransport();
    const { ev, log } = recorder();
    await t.connect({ url: 'u', token: 't' }, ev);
    const map = {};
    for (const reason of [1, 2, 3, 4, 5, 6, 7, 9, 10, 12, 14, undefined]) {
      log.length = 0;
      lastRoom.emit('Disconnected', reason);
      map[reason] = log[0][1].permanent;
    }
    assert.deepStrictEqual(Object.keys(map).filter((k) => map[k]).sort(), ['1', '10', '12', '2', '4', '5']);
  });

  await test('reactions: only our topic, only valid ids, never our own echo', async () => {
    const t = createTransport();
    const { ev, log } = recorder();
    await t.connect({ url: 'u', token: 't' }, ev);
    const enc = (s) => new TextEncoder().encode(s);
    const opp = { isLocal: false };
    lastRoom.emit('DataReceived', enc('r:gg'), opp, 0, 'cv-react');
    lastRoom.emit('DataReceived', enc('r:gg'), opp, 0, 'other-topic');
    lastRoom.emit('DataReceived', enc('r:nonsense'), opp, 0, 'cv-react');
    lastRoom.emit('DataReceived', enc('hello'), opp, 0, 'cv-react');
    lastRoom.emit('DataReceived', enc('r:like'), { isLocal: true }, 0, 'cv-react');
    lastRoom.emit('DataReceived', enc('r:' + 'x'.repeat(5000)), opp, 0, 'cv-react');
    assert.deepStrictEqual(log.filter((l) => l[0] === 'onReaction'), [['onReaction', 'gg']]);
  });

  await test('sending a reaction publishes a reliable, topic-tagged 3-byte message', async () => {
    const t = createTransport();
    await t.connect({ url: 'u', token: 't' }, recorder().ev);
    await t.sendReaction('wow');
    const d = lastRoom.calls.find((c) => c[0] === 'data');
    assert.strictEqual(d[1], 'r:wow');
    assert.deepStrictEqual(d[2], { reliable: true, topic: 'cv-react' });
  });

  await test('camera on: small capture + bitrate cap, no simulcast; changing quality restarts capture', async () => {
    const t = createTransport();
    await t.connect({ url: 'u', token: 't' }, recorder().ev);
    await t.setCamera(true, { width: 320, height: 240, fps: 15, maxBitrate: 180000 });
    let c = lastRoom.calls.filter((x) => x[0] === 'cam');
    assert.strictEqual(c.length, 1);
    assert.deepStrictEqual(c[0][2].resolution, { width: 320, height: 240, frameRate: 15 });
    assert.strictEqual(c[0][2].facingMode, 'user');
    assert.deepStrictEqual(c[0][3], { videoEncoding: { maxBitrate: 180000, maxFramerate: 15 }, simulcast: false });
    await t.setCamera(true, { width: 240, height: 180, fps: 10, maxBitrate: 80000 });
    c = lastRoom.calls.filter((x) => x[0] === 'cam');
    assert.deepStrictEqual(c.map((x) => x[1]), [true, false, true], 'off then on with the new profile');
    assert.strictEqual(c[2][3].videoEncoding.maxBitrate, 80000);
    await t.setCamera(false, { width: 1, height: 1, fps: 1, maxBitrate: 1 });
    assert.strictEqual(lastRoom.localParticipant.isCameraEnabled, false);
  });

  await test('microphone, audio session start/stop are idempotent', async () => {
    const t = createTransport();
    await t.connect({ url: 'u', token: 't' }, recorder().ev);
    audioCalls.length = 0;
    await t.startAudio();
    await t.startAudio();
    await t.stopAudio();
    await t.stopAudio();
    assert.deepStrictEqual(audioCalls, ['start', 'stop']);
    await t.setMicrophone(true);
    assert.strictEqual(lastRoom.localParticipant.isMicrophoneEnabled, true);
  });

  await test('video handles: hidden while muted/unsubscribed, present once subscribed', async () => {
    const t = createTransport();
    await t.connect({ url: 'u', token: 't' }, recorder().ev);
    const cam = pub('camera');
    lastRoom.remoteParticipants.set('opp', remote([cam]));
    assert.strictEqual(t.getVideo('remote'), null);
    cam.setSubscribed(true);
    const h = t.getVideo('remote');
    assert.ok(h && h.mirror === false && h.ref.publication === cam);
    cam.isMuted = true;
    assert.strictEqual(t.getVideo('remote'), null);
    assert.strictEqual(t.getVideo('local'), null);
  });

  await test('local media changes are reported (the phone can stop our camera)', async () => {
    const t = createTransport();
    const { ev, log } = recorder();
    await t.connect({ url: 'u', token: 't' }, ev);
    lastRoom.localParticipant.isCameraEnabled = false;
    lastRoom.localParticipant.isMicrophoneEnabled = true;
    lastRoom.emit('TrackMuted', {}, lastRoom.localParticipant);
    assert.deepStrictEqual(log.filter((l) => l[0] === 'onLocalMedia').pop(), ['onLocalMedia', false, true]);
  });

  await test('disconnect releases tracks and listeners', async () => {
    const t = createTransport();
    await t.connect({ url: 'u', token: 't' }, recorder().ev);
    const room = lastRoom;
    await t.disconnect();
    assert.ok(room.calls.some((c) => c[0] === 'removeAll'));
    assert.deepStrictEqual(room.calls.find((c) => c[0] === 'disconnect'), ['disconnect', true]);
    await t.disconnect(); // second call is harmless
  });

  Module._load = origLoad;
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) process.exit(1);
})();
