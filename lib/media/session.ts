// MediaSession: one live voice / video link for one game. It owns the state machine (connect, retry, degrade, pause
// in the background, permissions) and talks to a `Transport` (LiveKit on phones, nothing elsewhere).
//
// Rules this file exists to enforce:
//  1. NOTHING here can block or throw into the game. Every transport call is awaited under a timeout inside try/catch,
//     public methods never reject, and a stale async result (an older connection attempt) is dropped, not applied.
//  2. Media is optional. Not connected / denied / weak network / unavailable all just mean "fewer features"; moves,
//     clocks and the board never look at this state.
//  3. Nothing is sent or received without the player asking: the camera / mic start only from a tap (after the
//     permission flow), and the opponent's picture / voice is only subscribed when the viewer chooses to watch.
//  4. The network guard degrades video first (normal -> low -> audio only) and only then relies on reactions.
//
// Pure TypeScript with injected dependencies, so it is unit-tested in Node with a fake transport (tools/media).
import { backoffMs, barsFor, QualityGovernor } from './quality';
import { decodeReaction, RateLimiter } from './reactions';
import {
  VIDEO_PROFILES,
  initialMediaState,
  TokenError,
  type MediaState,
  type NetQuality,
  type PermissionKind,
  type PermissionState,
  type PermissionsApi,
  type ReactionId,
  type RemoteInfo,
  type TokenResult,
  type Transport,
  type TransportEvents,
  type VideoHandle,
  type VideoTier,
} from './types';

export type Clock = {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

export const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

export type SessionDeps = {
  /** Returns a transport, or null when this build cannot do live media (Expo Go, web, packages missing). */
  createTransport: () => Transport | null;
  getToken: (gameId: string, signal: AbortSignal) => Promise<TokenResult>;
  permissions: PermissionsApi;
  /** False when the feature is switched off / the app has no backend: the session stays 'unavailable'. */
  configured: boolean;
  clock?: Clock;
  random?: () => number;
};

export const LIMITS = {
  /** Wait after the game starts before the media libraries load and connect, so game start is never competing. */
  startDelayMs: 1500,
  tokenTimeoutMs: 10000,
  connectTimeoutMs: 15000,
  opTimeoutMs: 8000,
  /** After this many failed attempts in a row we stop and show "tap to retry" instead of draining the battery. */
  maxAttempts: 8,
  /** Backgrounded this long (a phone call, another app): leave the room entirely. */
  backgroundDisconnectMs: 25000,
  noticeMs: 7000,
  reactionGapMs: 1500,
  qualityTickMs: 1000,
} as const;

export type ToggleResult =
  | { status: 'done' }
  | { status: 'needs_rationale' }
  | { status: 'needs_settings' }
  | { status: 'declined' }
  | { status: 'unavailable' };

class TimeoutError extends Error {
  constructor(label: string) {
    super(`${label} timed out`);
    this.name = 'TimeoutError';
  }
}

export class MediaSession {
  private s: MediaState = initialMediaState();
  private listeners = new Set<() => void>();
  private clock: Clock;
  private random: () => number;

  private transport: Transport | null = null;
  private gameId: string | null = null;
  private active = false;
  private foreground = true;
  private online = true;
  private blocked = false;

  private gen = 0;
  private attempt = 0;
  private abort: AbortController | null = null;
  private startTimer: unknown = null;
  private retryTimer: unknown = null;
  private bgTimer: unknown = null;
  private noticeTimer: unknown = null;
  private tickTimer: unknown = null;

  private gov = new QualityGovernor();
  private lastQuality: NetQuality = 'unknown';
  private lastTier: VideoTier = 'normal';
  private profileTier: VideoTier | null = null;
  private audioOn = false;
  private reconciling = false;
  private dirty = false;
  private asked = new Set<PermissionKind>();
  private sendLimit: RateLimiter;
  private recvLimit: RateLimiter;

  constructor(private deps: SessionDeps) {
    this.clock = deps.clock ?? realClock;
    this.random = deps.random ?? Math.random;
    this.sendLimit = new RateLimiter(LIMITS.reactionGapMs);
    this.recvLimit = new RateLimiter(1000);
  }

  // ---- observation --------------------------------------------------------------------------------------------

  getState = (): MediaState => this.s;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getVideo(which: 'local' | 'remote'): VideoHandle | null {
    try {
      return this.transport?.getVideo(which) ?? null;
    } catch {
      return null;
    }
  }

  private set(patch: Partial<MediaState>): void {
    this.s = { ...this.s, ...patch };
    for (const l of Array.from(this.listeners)) {
      try {
        l();
      } catch {
        // A broken subscriber must never break the session.
      }
    }
  }

  private notice(text: string | null): void {
    if (this.noticeTimer) this.clock.clearTimeout(this.noticeTimer);
    this.noticeTimer = null;
    this.set({ notice: text });
    if (text) {
      this.noticeTimer = this.clock.setTimeout(() => {
        this.noticeTimer = null;
        this.set({ notice: null });
      }, LIMITS.noticeMs);
    }
  }

  // ---- lifecycle ----------------------------------------------------------------------------------------------

  /** A game started (or the screen mounted on a live game). Safe to call again with the same id. */
  start(gameId: string, opts: { standby?: boolean; blocked?: boolean } = {}): void {
    if (this.active && this.gameId === gameId) {
      if (opts.standby !== undefined) this.setStandby(opts.standby);
      return;
    }
    this.teardown();
    this.gameId = gameId;
    this.active = true;
    this.blocked = !!opts.blocked;
    this.asked.clear();
    this.gov.reset();
    this.lastTier = 'normal';
    this.attempt = 0;
    this.set({
      ...initialMediaState(),
      phase: this.deps.configured ? 'idle' : 'unavailable',
      unavailableReason: this.deps.configured ? null : 'not_configured',
      standby: opts.standby ?? true,
    });
    if (this.deps.configured && this.s.standby) this.scheduleStart();
  }

  /** The game ended / the screen closed. Leaves the room and releases the camera, microphone and audio session. */
  stop(): void {
    this.teardown();
    this.active = false;
    this.gameId = null;
    this.set({ ...initialMediaState(), phase: 'ended', ready: this.s.ready, standby: this.s.standby });
  }

  dispose(): void {
    this.stop();
    this.listeners.clear();
  }

  private clearTimers(): void {
    for (const key of ['startTimer', 'retryTimer', 'bgTimer', 'tickTimer'] as const) {
      if (this[key]) this.clock.clearTimeout(this[key]);
      this[key] = null;
    }
  }

  /** Drops the connection and every pending async result of the old one. */
  private teardown(): void {
    this.gen++;
    this.clearTimers();
    if (this.noticeTimer) this.clock.clearTimeout(this.noticeTimer);
    this.noticeTimer = null;
    try {
      this.abort?.abort();
    } catch {
      // ignore
    }
    this.abort = null;
    const t = this.transport;
    this.transport = null;
    this.profileTier = null;
    if (t) {
      const wasAudio = this.audioOn;
      this.audioOn = false;
      // Fire and forget: leaving must never make the caller wait.
      void (async () => {
        try {
          await this.timed(t.disconnect(), LIMITS.opTimeoutMs, 'disconnect');
        } catch {
          // ignore
        }
        if (wasAudio) {
          try {
            await this.timed(t.stopAudio(), LIMITS.opTimeoutMs, 'stopAudio');
          } catch {
            // ignore
          }
        }
      })();
    }
  }

  // ---- inputs from the app ------------------------------------------------------------------------------------

  setStandby(on: boolean): void {
    if (this.s.standby === on) return;
    this.set({ standby: on });
    if (!this.active) return;
    if (on) {
      if (!this.transport && this.deps.configured && this.s.phase !== 'unavailable') this.scheduleStart(0);
    } else {
      // Turned off by the player: leave the room, drop everything they had on.
      this.teardown();
      this.set({
        phase: 'idle',
        wantCamera: false,
        wantMic: false,
        cameraLive: false,
        micLive: false,
        watching: false,
        remote: { present: false, cameraOn: false, micOn: false, speaking: false },
        videoRev: this.s.videoRev + 1,
        notice: null,
      });
    }
  }

  setForeground(fg: boolean): void {
    if (this.foreground === fg) return;
    this.foreground = fg;
    if (!this.active) return;
    if (!fg) {
      // A call, another app or a locked phone: stop capturing right now, and leave the room if it lasts.
      void this.reconcile();
      if (this.bgTimer) this.clock.clearTimeout(this.bgTimer);
      this.bgTimer = this.clock.setTimeout(() => {
        this.bgTimer = null;
        if (this.foreground || !this.active || !this.transport) return;
        this.teardownConnectionOnly();
      }, LIMITS.backgroundDisconnectMs);
    } else {
      if (this.bgTimer) this.clock.clearTimeout(this.bgTimer);
      this.bgTimer = null;
      void this.afterForeground();
    }
  }

  private teardownConnectionOnly(): void {
    this.teardown();
    this.set({
      phase: 'idle',
      cameraLive: false,
      micLive: false,
      remote: { present: false, cameraOn: false, micOn: false, speaking: false },
      videoRev: this.s.videoRev + 1,
    });
  }

  private async afterForeground(): Promise<void> {
    // Permissions may have changed in Settings while we were away: re-read them, never prompt.
    await this.refreshPermissions();
    if (!this.active || !this.foreground) return;
    if (!this.transport && this.s.standby && this.deps.configured && this.s.phase !== 'unavailable') {
      this.attempt = 0;
      this.scheduleStart(0);
    } else {
      void this.reconcile();
    }
  }

  setOnline(on: boolean): void {
    const was = this.online;
    this.online = on;
    if (!on || was) return;
    // Back online: do not sit out a long back-off.
    if (this.active && this.foreground && this.s.standby && !this.transport && this.s.phase !== 'unavailable') {
      this.attempt = Math.min(this.attempt, 2);
      this.scheduleStart(0);
    }
  }

  /** Battery saver / data saver: never send more than low-quality video. */
  setPowerSaver(on: boolean): void {
    this.gov.setCeiling(on ? 'low' : 'normal');
    this.onTierMaybeChanged();
  }

  /** The viewer blocked this opponent's media on this device. */
  setBlocked(on: boolean, announce = false): void {
    this.blocked = on;
    if (on && this.s.watching) void this.setWatching(false);
    this.set({});
    if (announce) {
      this.notice(on ? 'Their video & voice is blocked on this device.' : 'Unblocked. Tap Watch to see and hear them.');
    }
  }

  isBlocked(): boolean {
    return this.blocked;
  }

  /** Manual retry after "paused" (tap on the notice). */
  retry(): void {
    if (!this.active || this.transport || this.s.phase === 'unavailable') return;
    this.attempt = 0;
    this.scheduleStart(0);
  }

  // ---- permissions & toggles ----------------------------------------------------------------------------------

  private permKey(kind: PermissionKind): 'camera' | 'microphone' {
    return kind;
  }

  private setPermission(kind: PermissionKind, state: PermissionState): void {
    this.set({ permission: { ...this.s.permission, [this.permKey(kind)]: state } });
  }

  async refreshPermissions(): Promise<void> {
    for (const kind of ['camera', 'microphone'] as const) {
      try {
        const st = await this.timed(this.deps.permissions.check(kind), LIMITS.opTimeoutMs, 'permission');
        this.setPermission(kind, st);
        if (st !== 'granted') {
          if (kind === 'camera' && this.s.wantCamera) this.set({ wantCamera: false });
          if (kind === 'microphone' && this.s.wantMic) this.set({ wantMic: false });
        }
      } catch {
        // Unknown: leave as is.
      }
    }
  }

  /** The camera / microphone button. Never prompts by itself: the caller shows the "why" screen first. */
  async toggle(kind: PermissionKind): Promise<ToggleResult> {
    try {
      if (!this.active || !this.s.standby || this.s.phase === 'unavailable') return { status: 'unavailable' };
      const wanted = kind === 'camera' ? this.s.wantCamera : this.s.wantMic;
      if (wanted) {
        this.set(kind === 'camera' ? { wantCamera: false } : { wantMic: false });
        void this.reconcile();
        return { status: 'done' };
      }
      const st = await this.timed(this.deps.permissions.check(kind), LIMITS.opTimeoutMs, 'permission');
      this.setPermission(kind, st);
      if (st === 'granted') {
        this.enable(kind);
        return { status: 'done' };
      }
      if (st === 'blocked') return { status: 'needs_settings' };
      if (this.asked.has(kind)) {
        this.say(kind, 'declined');
        return { status: 'declined' };
      }
      return { status: 'needs_rationale' };
    } catch {
      return { status: 'unavailable' };
    }
  }

  /** The player tapped "Not now" on the why-screen: do not ask again in this game. */
  declineRationale(kind: PermissionKind): void {
    this.asked.add(kind);
    this.say(kind, 'declined');
  }

  /** The player tapped "Continue" on the why-screen: now (and only now) the system dialog appears. */
  async confirmRationale(kind: PermissionKind): Promise<ToggleResult> {
    try {
      this.asked.add(kind);
      const st = await this.deps.permissions.request(kind); // user-paced: no timeout while the dialog is up
      this.setPermission(kind, st);
      if (st === 'granted') {
        this.enable(kind);
        return { status: 'done' };
      }
      this.say(kind, st === 'blocked' ? 'blocked' : 'declined');
      return st === 'blocked' ? { status: 'needs_settings' } : { status: 'declined' };
    } catch {
      return { status: 'unavailable' };
    }
  }

  async openSettings(): Promise<void> {
    try {
      await this.deps.permissions.openSettings();
    } catch {
      // ignore
    }
  }

  private say(kind: PermissionKind, why: 'declined' | 'blocked'): void {
    const what = kind === 'camera' ? 'Camera' : 'Microphone';
    this.notice(
      why === 'blocked'
        ? `${what} is blocked in Settings. You can still play, and send reactions.`
        : `${what} stays off. You can still play, and send reactions.`
    );
  }

  private enable(kind: PermissionKind): void {
    this.set(kind === 'camera' ? { wantCamera: true } : { wantMic: true });
    this.ensureTick();
    void this.reconcile();
  }

  async setWatching(on: boolean): Promise<void> {
    if (on && this.blocked) return;
    if (this.s.watching === on) return;
    this.set({ watching: on });
    const t = this.transport;
    if (t && this.s.phase === 'connected') {
      try {
        await this.timed(t.setWatching(on), LIMITS.opTimeoutMs, 'watch');
      } catch {
        this.notice('Could not load the opponent’s video. Try again.');
        this.set({ watching: false });
      }
    }
    void this.reconcile();
  }

  setRemoteAudioMuted(muted: boolean): void {
    this.set({ remoteAudioMuted: muted });
    try {
      this.transport?.setRemoteAudioMuted(muted);
    } catch {
      // ignore
    }
  }

  async sendReaction(id: ReactionId): Promise<void> {
    const now = this.clock.now();
    if (!this.sendLimit.allow(now)) return;
    this.set({ reaction: { id, from: 'self', at: now } });
    const t = this.transport;
    if (!t || this.s.phase !== 'connected') return; // shown locally only; reactions are best-effort
    try {
      await this.timed(t.sendReaction(id), LIMITS.opTimeoutMs, 'reaction');
    } catch {
      // best effort
    }
  }

  // ---- connecting ---------------------------------------------------------------------------------------------

  private scheduleStart(delay: number = LIMITS.startDelayMs): void {
    if (this.startTimer) this.clock.clearTimeout(this.startTimer);
    if (this.retryTimer) this.clock.clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.startTimer = this.clock.setTimeout(() => {
      this.startTimer = null;
      void this.connect();
    }, delay);
  }

  private async connect(): Promise<void> {
    if (!this.active || !this.gameId || !this.s.standby || this.transport) return;
    if (!this.foreground || !this.online) return; // resumes through setForeground / setOnline
    try {
      this.abort?.abort(); // an older token request still in flight is no longer wanted
    } catch {
      // ignore
    }
    const gen = ++this.gen;
    const gameId = this.gameId;
    this.set({ phase: this.attempt > 0 ? 'reconnecting' : 'connecting' });
    let transport: Transport | null = null;
    try {
      transport = this.deps.createTransport();
      if (gen !== this.gen) return;
      if (!transport) {
        this.set({ phase: 'unavailable', unavailableReason: 'not_built', ready: false });
        return;
      }
      this.set({ ready: true });
      void this.refreshPermissions();

      this.abort = new AbortController();
      const signal = this.abort.signal;
      const creds = await this.timed(this.deps.getToken(gameId, signal), LIMITS.tokenTimeoutMs, 'token');
      if (gen !== this.gen) return;

      this.transport = transport;
      await this.timed(transport.connect(creds, this.eventsFor(gen)), LIMITS.connectTimeoutMs, 'connect');
      if (gen !== this.gen) {
        // A newer attempt / stop() happened while we were connecting: let go of this one.
        void transport.disconnect().catch(() => {});
        return;
      }
      this.attempt = 0;
      this.lastQuality = 'unknown';
      this.set({ phase: 'connected', notice: null });
      this.ensureTick();
      void this.reconcile();
    } catch (err) {
      if (gen !== this.gen) {
        if (transport) void Promise.resolve(transport.disconnect()).catch(() => {});
        return;
      }
      if (this.transport === transport && transport) {
        this.transport = null;
        void Promise.resolve(transport.disconnect()).catch(() => {});
      }
      this.handleConnectError(err);
    }
  }

  private handleConnectError(err: unknown): void {
    if (err instanceof TokenError && !err.retryable) {
      // The server said no (not a player, game over, function not deployed). Retrying would not help.
      this.set({
        phase: 'unavailable',
        unavailableReason: err.status === 404 || err.status === 501 ? 'not_configured' : 'server',
        notice: null,
      });
      return;
    }
    this.scheduleRetry();
  }

  private scheduleRetry(): void {
    this.attempt++;
    if (this.attempt > LIMITS.maxAttempts) {
      this.set({ phase: 'idle', notice: 'Voice & video paused. Tap to try again.' });
      return;
    }
    this.set({ phase: 'reconnecting' });
    if (this.retryTimer) this.clock.clearTimeout(this.retryTimer);
    this.retryTimer = this.clock.setTimeout(() => {
      this.retryTimer = null;
      void this.connect();
    }, backoffMs(this.attempt, this.random));
  }

  private eventsFor(gen: number): TransportEvents {
    const live = () => gen === this.gen && this.active;
    return {
      onConnected: () => {
        if (live()) this.set({ phase: 'connected' });
      },
      onReconnecting: () => {
        // A dropped link matters more than any passing note, so it replaces it.
        if (live()) this.set({ phase: 'reconnecting', notice: null });
      },
      onReconnected: () => {
        if (!live()) return;
        this.attempt = 0;
        this.set({ phase: 'connected' });
        void this.reconcile();
      },
      onDisconnected: (info) => {
        if (!live()) return;
        const t = this.transport;
        this.transport = null;
        this.audioOn = false;
        if (t) void Promise.resolve(t.disconnect()).catch(() => {});
        this.set({
          cameraLive: false,
          micLive: false,
          remote: { present: false, cameraOn: false, micOn: false, speaking: false },
          videoRev: this.s.videoRev + 1,
        });
        if (info.permanent) {
          this.set({
            phase: 'idle',
            notice: 'Voice & video ended — this game is open on another device.',
          });
          return;
        }
        this.gen++; // invalidate this connection's remaining events
        this.scheduleRetry();
      },
      onQuality: (q) => {
        if (!live()) return;
        this.lastQuality = q;
        const bars = barsFor(q);
        if (bars !== null && bars !== this.s.bars) this.set({ bars });
        this.onTierMaybeChanged();
      },
      onRemote: (r: RemoteInfo) => {
        if (live()) this.set({ remote: r });
      },
      onReaction: (id) => {
        if (!live()) return;
        if (!this.recvLimit.allow(this.clock.now())) return;
        this.set({ reaction: { id, from: 'remote', at: this.clock.now() } });
      },
      onVideoChanged: () => {
        if (live()) this.set({ videoRev: this.s.videoRev + 1 });
      },
      onLocalMedia: (cameraOn, micOn) => {
        if (live()) this.noteLocalMedia(cameraOn, micOn);
      },
    };
  }

  // ---- the network guard ----------------------------------------------------------------------------------------

  private ensureTick(): void {
    if (this.tickTimer) return;
    const tick = () => {
      this.tickTimer = null;
      if (!this.active || this.s.phase !== 'connected') return;
      if (!(this.s.wantCamera || this.s.cameraLive)) return; // nothing to protect: no timer, no wakeups
      this.onTierMaybeChanged();
      this.tickTimer = this.clock.setTimeout(tick, LIMITS.qualityTickMs);
    };
    this.tickTimer = this.clock.setTimeout(tick, LIMITS.qualityTickMs);
  }

  private onTierMaybeChanged(): void {
    const tier = this.gov.feed(this.lastQuality, this.clock.now());
    if (tier === this.lastTier) return;
    const prev = this.lastTier;
    this.lastTier = tier;
    const degraded = tier !== 'normal';
    this.set({ tier, degraded });
    if (this.s.wantCamera) {
      if (tier === 'off') this.notice('Weak connection — video paused. Your voice and your game are not affected.');
      else if (tier === 'low') this.notice(prev === 'off' ? 'Connection is better — video is coming back.' : 'Weak connection — lowering video quality.');
      else if (prev !== 'normal') this.notice('Connection recovered — video back to normal.');
    }
    void this.reconcile();
  }

  // ---- reconciling what we WANT with what is actually live --------------------------------------------------------

  private async reconcile(): Promise<void> {
    if (this.reconciling) {
      this.dirty = true;
      return;
    }
    this.reconciling = true;
    try {
      let rounds = 0;
      do {
        this.dirty = false;
        await this.reconcileOnce();
        rounds++;
      } while (this.dirty && rounds < 5);
    } catch {
      // never escapes
    } finally {
      this.reconciling = false;
    }
  }

  private async reconcileOnce(): Promise<void> {
    const t = this.transport;
    const gen = this.gen;
    if (!t || this.s.phase !== 'connected') {
      if (this.s.cameraLive || this.s.micLive) this.set({ cameraLive: false, micLive: false });
      return;
    }
    const tier = this.gov.current();
    const fg = this.foreground;
    const wantCam = this.s.wantCamera && fg && tier !== 'off' && this.s.permission.camera === 'granted';
    const wantMic = this.s.wantMic && fg && this.s.permission.microphone === 'granted';
    const needAudio = fg && (wantMic || this.s.watching);

    // Audio session (volume routing, audio focus) only while a voice feature is actually in use, so a player's own
    // music is left alone the rest of the time.
    if (needAudio && !this.audioOn) {
      try {
        await this.timed(t.startAudio(), LIMITS.opTimeoutMs, 'startAudio');
        this.audioOn = true;
      } catch {
        // Carry on: video-only still works.
      }
      if (gen !== this.gen) return;
    }

    if (wantMic !== this.s.micLive) {
      try {
        await this.timed(t.setMicrophone(wantMic), LIMITS.opTimeoutMs, 'microphone');
        if (gen !== this.gen) return;
        this.set({ micLive: wantMic });
      } catch {
        if (gen !== this.gen) return;
        this.set({ wantMic: false, micLive: false });
        this.notice('Couldn’t start the microphone. Check that no other app is using it.');
      }
    }

    const profileChanged = wantCam && this.profileTier !== null && this.profileTier !== tier;
    if (wantCam !== this.s.cameraLive || profileChanged) {
      try {
        const profile = VIDEO_PROFILES[tier === 'low' ? 'low' : 'normal'];
        await this.timed(t.setCamera(wantCam, profile), LIMITS.opTimeoutMs, 'camera');
        if (gen !== this.gen) return;
        this.profileTier = wantCam ? tier : null;
        this.set({ cameraLive: wantCam, videoRev: this.s.videoRev + 1 });
      } catch {
        if (gen !== this.gen) return;
        this.profileTier = null;
        this.set({ wantCamera: false, cameraLive: false });
        this.notice('Couldn’t start the camera. Check that no other app is using it.');
      }
    } else if (wantCam && this.profileTier === null) {
      this.profileTier = tier;
    }

    if (!needAudio && this.audioOn) {
      try {
        await this.timed(t.stopAudio(), LIMITS.opTimeoutMs, 'stopAudio');
      } catch {
        // ignore
      }
      if (gen !== this.gen) return;
      this.audioOn = false;
    }
    if (this.s.wantCamera || this.s.cameraLive) this.ensureTick();
  }

  /** Called by the transport adapter when the OS stops our camera / mic (revoked in Settings, taken by a call). */
  noteLocalMedia(cameraOn: boolean, micOn: boolean): void {
    if (!this.active || this.s.phase !== 'connected' || this.reconciling) return;
    const patch: Partial<MediaState> = {};
    if (this.s.cameraLive && !cameraOn && this.foreground && this.gov.current() !== 'off') {
      patch.cameraLive = false;
      patch.wantCamera = false;
      this.notice('The camera was stopped by the phone.');
    }
    if (this.s.micLive && !micOn && this.foreground) {
      patch.micLive = false;
      patch.wantMic = false;
      this.notice('The microphone was stopped by the phone.');
    }
    if (Object.keys(patch).length) this.set(patch);
  }

  // ---- helpers ----------------------------------------------------------------------------------------------------

  private timed<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const h = this.clock.setTimeout(() => reject(new TimeoutError(label)), ms);
      p.then(
        (v) => {
          this.clock.clearTimeout(h);
          resolve(v);
        },
        (e) => {
          this.clock.clearTimeout(h);
          reject(e);
        }
      );
    });
  }
}
