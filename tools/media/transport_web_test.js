// Tests the browser side of the LiveKit adapter (lib/media/transport.ts) against a fake LiveKit and a tiny fake page:
// support detection, "livekit-client is only fetched when a game connects", remote audio attach/remove, muting, and
// that nothing throws into the game.   bash tools/media/build.sh && node tools/media/transport_web_test.js
const assert = require('assert');
const Module = require('module');
const path = require('path');
const { EventEmitter } = require('events');

// ---- a tiny fake page --------------------------------------------------------------------------------------------
function makeDom() {
  const byId = new Map();
  const body = {
    children: [],
    appendChild(el) {
      this.children.push(el);
      el.parent = this;
      if (el.id) byId.set(el.id, el);
    },
  };
  const dom = {
    body,
    byId,
    createElement(tag) {
      const el = {
        tag,
        id: '',
        attrs: {},
        style: {},
        children: [],
        setAttribute(k, v) {
          this.attrs[k] = v;
          if (k === 'id') this.id = v;
        },
        appendChild(c) {
          this.children.push(c);
          c.parent = this;
        },
        remove() {
          if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this);
          if (this.id) byId.delete(this.id);
          this.parent = null;
        },
      };
      return el;
    },
    getElementById: (id) => byId.get(id) ?? null,
  };
  return dom;
}
function installPage({ secure = true, rtc = true, devices = true } = {}) {
  global.document = makeDom();
  global.window = { isSecureContext: secure };
  if (rtc) global.window.RTCPeerConnection = function RTCPeerConnection() {};
  Object.defineProperty(global, 'navigator', { value: devices ? { mediaDevices: { getUserMedia: async () => ({}) } } : {}, configurable: true });
}
function removePage() {
  delete global.window;
  delete global.document;
}

// ---- fake livekit-client ------------------------------------------------------------------------------------------
const RoomEvent = {};
for (const n of ['Reconnecting', 'Reconnected', 'Disconnected', 'ConnectionQualityChanged', 'ParticipantConnected', 'ParticipantDisconnected', 'TrackPublished', 'TrackUnpublished', 'ActiveSpeakersChanged', 'TrackMuted', 'TrackUnmuted', 'TrackSubscribed', 'TrackUnsubscribed', 'LocalTrackPublished', 'LocalTrackUnpublished', 'MediaDevicesError', 'DataReceived']) RoomEvent[n] = n;
const Track = { Source: { Camera: 'camera', Microphone: 'microphone', ScreenShare: 'screen_share' } };
let lastRoom = null;
let startAudioBehaviour = 'ok';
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
  async startAudio() {
    this.calls.push(['startAudio']);
    if (startAudioBehaviour === 'reject') throw new Error('autoplay blocked');
  }
  removeAllListeners() {
    this.calls.push(['removeAll']);
    return super.removeAllListeners();
  }
}
const fakeClient = { Room: FakeRoom, RoomEvent, Track, AudioPresets: { speech: { maxBitrate: 24000 } } };

let loads = 0;
let present = true;
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'livekit-client') {
    loads++;
    if (!present) throw new Error('Cannot find module livekit-client');
    return fakeClient;
  }
  return origLoad.apply(this, arguments);
};
function freshAdapter() {
  const p = path.resolve(__dirname, 'lib/transport.js');
  delete require.cache[p];
  return require(p);
}

function audioTrack() {
  const t = {
    kind: 'audio',
    volume: 1,
    els: [],
    attach() {
      const el = global.document.createElement('audio');
      this.els.push(el);
      return el;
    },
    detach() {
      const els = this.els;
      this.els = [];
      return els;
    },
    setVolume(v) {
      this.volume = v;
    },
  };
  return t;
}
function audioPub(track) {
  return { source: 'microphone', kind: 'audio', isMuted: false, isSubscribed: true, track, trackSid: 'a1', setSubscribed() {}, setEnabled() {} };
}
function remoteWith(pubs) {
  return {
    isLocal: false,
    isSpeaking: false,
    trackPublications: new Map(pubs.map((x) => [x.source, x])),
    getTrackPublication(src) {
      return this.trackPublications.get(src);
    },
  };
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
  console.log('web transport');
  await test('no page / insecure page / no WebRTC / no getUserMedia -> no transport (feature stays hidden)', () => {
    removePage();
    assert.strictEqual(freshAdapter().createTransport(), null, 'no window');
    installPage({ secure: false });
    assert.strictEqual(freshAdapter().createTransport(), null, 'insecure page');
    installPage({ rtc: false });
    assert.strictEqual(freshAdapter().createTransport(), null, 'no RTCPeerConnection');
    installPage({ devices: false });
    assert.strictEqual(freshAdapter().createTransport(), null, 'no mediaDevices');
    installPage();
    assert.ok(freshAdapter().createTransport(), 'secure page with WebRTC');
  });

  await test('livekit-client is fetched only when the call connects, never when the transport is made', async () => {
    installPage();
    loads = 0;
    const t = freshAdapter().createTransport();
    assert.strictEqual(loads, 0);
    await t.connect({ url: 'wss://x', token: 'tok' }, recorder().ev);
    assert.strictEqual(loads, 1);
    const c = lastRoom.calls.find((x) => x[0] === 'connect');
    assert.deepStrictEqual(c[3], { autoSubscribe: false }, 'nothing of the opponent is downloaded until Watch');
    assert.strictEqual(lastRoom.opts.adaptiveStream, true);
    assert.strictEqual(lastRoom.opts.dynacast, true);
    await t.disconnect();
  });

  await test('library cannot be loaded -> connect rejects with a plain error (the session turns that into a retry/notice)', async () => {
    installPage();
    present = false;
    const t = freshAdapter().createTransport();
    let err = null;
    try {
      await t.connect({ url: 'u', token: 't' }, recorder().ev);
    } catch (e) {
      err = e;
    }
    present = true;
    assert.ok(err && /not available/.test(err.message));
  });

  await test('calls before connecting fail cleanly, getVideo is just empty', async () => {
    installPage();
    const t = freshAdapter().createTransport();
    await assert.rejects(() => t.setCamera(true, { width: 1, height: 1, fps: 1, maxBitrate: 1 }), /not connected/);
    await assert.rejects(() => t.setMicrophone(true), /not connected/);
    await assert.rejects(() => t.sendReaction('gg'), /not connected/);
    assert.strictEqual(t.getVideo('local'), null);
    assert.strictEqual(t.getVideo('remote'), null);
    await t.stopAudio();
    await t.disconnect();
  });

  await test('remote audio is attached to a hidden element so it can be heard, and removed with its track', async () => {
    installPage();
    const t = freshAdapter().createTransport();
    await t.connect({ url: 'u', token: 't' }, recorder().ev);
    const tr = audioTrack();
    lastRoom.remoteParticipants.set('p', remoteWith([audioPub(tr)]));
    lastRoom.emit('TrackSubscribed', tr, audioPub(tr), {});
    const holder = global.document.getElementById('cv-media-audio');
    assert.ok(holder, 'holder created');
    assert.strictEqual(holder.children.length, 1);
    assert.strictEqual(holder.children[0].attrs['data-cv'], 'remote-audio');
    assert.strictEqual(holder.attrs['aria-hidden'], 'true');
    lastRoom.emit('TrackUnsubscribed', tr, audioPub(tr), {});
    assert.strictEqual(holder.children.length, 0, 'element removed with the track');
    await t.disconnect();
  });

  await test('video tracks are not attached by the transport (the tile does that)', async () => {
    installPage();
    const t = freshAdapter().createTransport();
    await t.connect({ url: 'u', token: 't' }, recorder().ev);
    let attached = 0;
    lastRoom.emit('TrackSubscribed', { kind: 'video', attach: () => attached++ }, {}, {});
    assert.strictEqual(attached, 0);
    assert.strictEqual(global.document.getElementById('cv-media-audio'), null);
    await t.disconnect();
  });

  await test('muting the opponent sets the volume to 0 and back; a choice made before connecting is remembered', async () => {
    installPage();
    const t = freshAdapter().createTransport();
    t.setRemoteAudioMuted(true); // before connect
    await t.connect({ url: 'u', token: 't' }, recorder().ev);
    const tr = audioTrack();
    lastRoom.remoteParticipants.set('p', remoteWith([audioPub(tr)]));
    lastRoom.emit('TrackSubscribed', tr, audioPub(tr), {});
    assert.strictEqual(tr.volume, 0, 'muted from the start');
    t.setRemoteAudioMuted(false);
    assert.strictEqual(tr.volume, 1);
    t.setRemoteAudioMuted(true);
    assert.strictEqual(tr.volume, 0);
    await t.disconnect();
  });

  await test('startAudio asks the browser to play sound once; a refusal never throws into the game', async () => {
    installPage();
    const t = freshAdapter().createTransport();
    await t.connect({ url: 'u', token: 't' }, recorder().ev);
    await t.startAudio();
    await t.startAudio(); // idempotent
    assert.strictEqual(lastRoom.calls.filter((c) => c[0] === 'startAudio').length, 1);
    await t.stopAudio();
    startAudioBehaviour = 'reject';
    await t.startAudio();
    startAudioBehaviour = 'ok';
    await t.disconnect();
  });

  await test('disconnect releases the room, the listeners and every audio element', async () => {
    installPage();
    const t = freshAdapter().createTransport();
    await t.connect({ url: 'u', token: 't' }, recorder().ev);
    const tr = audioTrack();
    lastRoom.emit('TrackSubscribed', tr, audioPub(tr), {});
    assert.ok(global.document.getElementById('cv-media-audio'));
    const room = lastRoom;
    await t.disconnect();
    assert.deepStrictEqual(room.calls.find((c) => c[0] === 'disconnect'), ['disconnect', true]);
    assert.ok(room.calls.some((c) => c[0] === 'removeAll'));
    assert.strictEqual(global.document.getElementById('cv-media-audio'), null, 'no audio element left behind');
    await t.disconnect(); // harmless twice
  });

  await test('the camera / mic / reaction path is the same shared adapter (capture profile + reaction topic)', async () => {
    installPage();
    const t = freshAdapter().createTransport();
    await t.connect({ url: 'u', token: 't' }, recorder().ev);
    await t.setCamera(true, { width: 320, height: 240, fps: 15, maxBitrate: 180000 });
    const cam = lastRoom.calls.find((c) => c[0] === 'cam' && c[1] === true);
    assert.deepStrictEqual(cam[2].resolution, { width: 320, height: 240, frameRate: 15 });
    assert.strictEqual(cam[3].simulcast, false);
    await t.sendReaction('gg');
    const d = lastRoom.calls.find((c) => c[0] === 'data');
    assert.strictEqual(d[2].topic, 'cv-react');
    await t.disconnect();
  });

  Module._load = origLoad;
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) process.exit(1);
})();
