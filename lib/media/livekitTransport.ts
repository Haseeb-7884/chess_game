// The LiveKit adapter shared by the phone app (transport.native.ts) and the browser (transport.ts).
//
// It is the ONLY code that talks to a LiveKit Room. Every LiveKit event is translated into the small TransportEvents
// contract (lib/media/types.ts) and every method may throw / reject: MediaSession wraps each call in a timeout +
// try/catch, so nothing here can reach the game. The few things that differ between a phone and a browser (audio
// session, attaching remote audio, muting it) are injected as PlatformHooks.
import { decodeReaction, encodeReaction } from './reactions';
import type {
  NetQuality,
  RemoteInfo,
  Transport,
  TransportEvents,
  TokenResult,
  VideoHandle,
  VideoProfile,
  ReactionId,
} from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Lk = { client: any; rn?: any };

export type PlatformHooks = {
  /** Make remote audio audible (phone: start the OS audio session; browser: satisfy the autoplay rule). */
  startAudio(room: any): Promise<void>;
  stopAudio(room: any): Promise<void>;
  /** Silence / restore one subscribed remote audio track. */
  muteAudio(pub: any, muted: boolean): void;
  /** Browser only: a remote track arrived / went away (audio has to be attached to an element to be heard). */
  trackSubscribed?(track: any): void;
  trackUnsubscribed?(track: any): void;
  /** Browser only: everything is being torn down. */
  closed?(): void;
};

// DisconnectReason values (livekit protocol): retrying cannot help for these.
const PERMANENT_REASONS = new Set([1, 2, 4, 5, 10, 12]); // client-initiated, duplicate identity, removed, room deleted/closed, rejected
const REACTION_TOPIC = 'cv-react';

export class LiveKitTransport implements Transport {
  private room: any = null;
  private events: TransportEvents | null = null;
  private watching = false;
  private remoteMuted = false;
  private audioStarted = false;
  private enc = new TextEncoder();
  private dec = new TextDecoder();

  constructor(
    private lk: Lk,
    private hooks: PlatformHooks
  ) {}

  async connect(creds: TokenResult, events: TransportEvents): Promise<void> {
    const { Room, RoomEvent, AudioPresets } = this.lk.client;
    this.events = events;
    const room = new Room({
      // Ask the server for only as much video as the small tile can show, and stop sending layers nobody watches.
      adaptiveStream: true,
      dynacast: true,
      stopLocalTrackOnUnpublish: true,
      audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      publishDefaults: {
        simulcast: false, // one small layer: 1:1 call, tiny tile
        dtx: true, // no bits while silent
        red: true, // redundant audio frames: speech survives packet loss
        audioPreset: AudioPresets.speech,
        videoCodec: 'vp8',
      },
    });
    this.room = room;

    room.on(RoomEvent.Reconnecting, () => events.onReconnecting());
    room.on(RoomEvent.Reconnected, () => events.onReconnected());
    room.on(RoomEvent.Disconnected, (reason?: number) => {
      events.onDisconnected({
        permanent: reason !== undefined && PERMANENT_REASONS.has(reason),
        reason: String(reason ?? 'unknown'),
      });
    });
    room.on(RoomEvent.ConnectionQualityChanged, (quality: string, participant: any) => {
      if (participant?.isLocal) events.onQuality(quality as NetQuality);
    });
    const remoteChanged = () => this.pushRemote();
    for (const ev of [
      RoomEvent.ParticipantConnected,
      RoomEvent.ParticipantDisconnected,
      RoomEvent.TrackPublished,
      RoomEvent.TrackUnpublished,
      RoomEvent.ActiveSpeakersChanged,
    ]) {
      room.on(ev, remoteChanged);
    }
    room.on(RoomEvent.TrackPublished, (pub: any, participant: any) => {
      // The viewer already chose to watch: pick up a camera / mic the opponent turns on later.
      if (this.watching && !participant?.isLocal) this.subscribe(pub, true);
    });
    for (const ev of [RoomEvent.TrackMuted, RoomEvent.TrackUnmuted]) {
      room.on(ev, (_pub: any, participant: any) => {
        if (participant?.isLocal) this.pushLocal();
        else this.pushRemote();
      });
    }
    for (const ev of [RoomEvent.TrackSubscribed, RoomEvent.TrackUnsubscribed]) {
      room.on(ev, (track: any) => {
        try {
          if (track) (ev === RoomEvent.TrackSubscribed ? this.hooks.trackSubscribed : this.hooks.trackUnsubscribed)?.(track);
        } catch {
          // ignore: a browser audio element must never break the connection
        }
        this.applyRemoteMute();
        this.pushRemote();
        events.onVideoChanged();
      });
    }
    for (const ev of [RoomEvent.LocalTrackPublished, RoomEvent.LocalTrackUnpublished]) {
      room.on(ev, () => {
        this.pushLocal();
        events.onVideoChanged();
      });
    }
    room.on(RoomEvent.MediaDevicesError, () => this.pushLocal());
    room.on(RoomEvent.DataReceived, (payload: Uint8Array, participant: any, _kind: any, topic?: string) => {
      if (topic !== REACTION_TOPIC || participant?.isLocal) return;
      const id = decodeReaction(this.dec.decode(payload).slice(0, 16));
      if (id) events.onReaction(id);
    });

    // autoSubscribe:false -> nothing of the opponent is downloaded until the viewer taps "Watch".
    await room.connect(creds.url, creds.token, { autoSubscribe: false });
    this.pushRemote();
    events.onConnected();
  }

  async disconnect(): Promise<void> {
    const room = this.room;
    this.room = null;
    this.watching = false;
    if (room) {
      try {
        room.removeAllListeners();
      } catch {
        // ignore
      }
      try {
        await room.disconnect(true);
      } finally {
        this.audioStarted = false;
        this.hooks.closed?.();
      }
    } else {
      this.hooks.closed?.();
    }
  }

  async setCamera(on: boolean, profile: VideoProfile): Promise<void> {
    const lp = this.room?.localParticipant;
    if (!lp) throw new Error('not connected');
    if (!on) {
      await lp.setCameraEnabled(false);
      return;
    }
    const capture = {
      facingMode: 'user',
      resolution: { width: profile.width, height: profile.height, frameRate: profile.fps },
    };
    const publish = {
      videoEncoding: { maxBitrate: profile.maxBitrate, maxFramerate: profile.fps },
      simulcast: false,
    };
    // Changing quality = restart the capture with the new profile (rare: only when the network guard steps).
    if (lp.isCameraEnabled) await lp.setCameraEnabled(false);
    await lp.setCameraEnabled(true, capture, publish);
  }

  async setMicrophone(on: boolean): Promise<void> {
    const lp = this.room?.localParticipant;
    if (!lp) throw new Error('not connected');
    await lp.setMicrophoneEnabled(on);
  }

  async setWatching(on: boolean): Promise<void> {
    this.watching = on;
    for (const p of this.remoteParticipants()) {
      for (const pub of p.trackPublications.values()) this.subscribe(pub, on);
    }
    this.pushRemote();
    this.events?.onVideoChanged();
  }

  setRemoteAudioMuted(muted: boolean): void {
    this.remoteMuted = muted;
    this.applyRemoteMute();
  }

  async sendReaction(id: ReactionId): Promise<void> {
    const lp = this.room?.localParticipant;
    if (!lp) throw new Error('not connected');
    await lp.publishData(this.enc.encode(encodeReaction(id)), { reliable: true, topic: REACTION_TOPIC });
  }

  async startAudio(): Promise<void> {
    if (this.audioStarted) return;
    await this.hooks.startAudio(this.room);
    this.audioStarted = true;
  }

  async stopAudio(): Promise<void> {
    if (!this.audioStarted) return;
    this.audioStarted = false;
    await this.hooks.stopAudio(this.room);
  }

  getVideo(which: 'local' | 'remote'): VideoHandle | null {
    const { Track } = this.lk.client;
    if (which === 'local') {
      const lp = this.room?.localParticipant;
      const pub = lp?.getTrackPublication(Track.Source.Camera);
      if (!lp || !pub?.track || pub.isMuted) return null;
      return { key: pub.trackSid ?? 'local', ref: { participant: lp, publication: pub, source: Track.Source.Camera }, mirror: true };
    }
    for (const p of this.remoteParticipants()) {
      const pub = p.getTrackPublication(Track.Source.Camera);
      if (pub?.isSubscribed && pub.track && !pub.isMuted) {
        return { key: pub.trackSid ?? 'remote', ref: { participant: p, publication: pub, source: Track.Source.Camera }, mirror: false };
      }
    }
    return null;
  }

  // ---- internals ------------------------------------------------------------------------------------------------

  private remoteParticipants(): any[] {
    const m = this.room?.remoteParticipants;
    return m ? Array.from(m.values()) : [];
  }

  private subscribe(pub: any, on: boolean): void {
    const { Track } = this.lk.client;
    if (pub?.source !== Track.Source.Camera && pub?.source !== Track.Source.Microphone) return; // never screen-share etc.
    try {
      pub.setSubscribed(on);
    } catch {
      // ignore: best effort
    }
  }

  private applyRemoteMute(): void {
    for (const p of this.remoteParticipants()) {
      for (const pub of p.trackPublications.values()) {
        try {
          if (pub.kind === 'audio' && pub.track) this.hooks.muteAudio(pub, this.remoteMuted);
        } catch {
          // ignore
        }
      }
    }
  }

  private pushRemote(): void {
    const { Track } = this.lk.client;
    const p = this.remoteParticipants()[0];
    const info: RemoteInfo = { present: !!p, cameraOn: false, micOn: false, speaking: false };
    if (p) {
      const cam = p.getTrackPublication(Track.Source.Camera);
      const mic = p.getTrackPublication(Track.Source.Microphone);
      info.cameraOn = !!cam && !cam.isMuted;
      info.micOn = !!mic && !mic.isMuted;
      info.speaking = !!p.isSpeaking;
    }
    this.events?.onRemote(info);
  }

  private pushLocal(): void {
    const lp = this.room?.localParticipant;
    if (!lp) return;
    this.events?.onLocalMedia(!!lp.isCameraEnabled, !!lp.isMicrophoneEnabled);
  }
}
