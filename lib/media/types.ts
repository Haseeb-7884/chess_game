// Types shared by the live camera / voice bubble ("media") module.
//
// The whole of lib/media is deliberately separate from the game: nothing in the game code imports it except one hook
// (components/media/useMatchMedia) that GameScreen calls, and nothing in here imports the game. This file and the
// other pure files (quality, reactions, session) have no React Native imports, so Node can unit-test them
// (tools/media/run.sh).

/** idle = not connected (turned off, or waiting its turn); unavailable = cannot work in this build/environment. */
export type MediaPhase = 'idle' | 'unavailable' | 'connecting' | 'connected' | 'reconnecting' | 'ended';

/**
 * not_built      - this build has no WebRTC (Expo Go, or a build made before the packages were added)
 * not_configured - the media server has not been set up (token function missing / feature switched off)
 * server         - the server refused (not a player in this game, game not active, rate limited for good)
 */
export type UnavailableReason = 'not_built' | 'not_configured' | 'server';

/** The connection quality of OUR link to the media server, as reported by the transport. */
export type NetQuality = 'excellent' | 'good' | 'poor' | 'lost' | 'unknown';
export type Bars = 0 | 1 | 2 | 3;

/** What we are allowed to send right now. 'off' means audio only (video paused by the network guard). */
export type VideoTier = 'normal' | 'low' | 'off';

export type PermissionKind = 'camera' | 'microphone';
/** blocked = denied and the system will not ask again (the user has to open Settings). */
export type PermissionState = 'granted' | 'undetermined' | 'denied' | 'blocked';

export type VideoProfile = { width: number; height: number; fps: number; maxBitrate: number };

/** Small on purpose: a 90 px tile never needs more, and it keeps the upload far below what a weak link can carry. */
export const VIDEO_PROFILES: Record<'normal' | 'low', VideoProfile> = {
  normal: { width: 320, height: 240, fps: 15, maxBitrate: 180_000 },
  low: { width: 240, height: 180, fps: 10, maxBitrate: 80_000 },
};

export type RemoteInfo = {
  /** The opponent is in the media room. */
  present: boolean;
  cameraOn: boolean;
  micOn: boolean;
  speaking: boolean;
};

export type ReactionEvent = { id: ReactionId; from: 'self' | 'remote'; at: number };

export const REACTION_IDS = ['like', 'clap', 'wow', 'oops', 'gg'] as const;
export type ReactionId = (typeof REACTION_IDS)[number];

export type MediaState = {
  phase: MediaPhase;
  unavailableReason: UnavailableReason | null;
  /** The media libraries loaded and this build can do live media. Used to hide the feature in Expo Go. */
  ready: boolean;
  /** The user switched voice & video off for this device (their standing choice). */
  standby: boolean;
  remote: RemoteInfo;
  /** What the user asked for. Actual publishing also needs the network guard, foreground and permission. */
  wantCamera: boolean;
  wantMic: boolean;
  /** What is actually being sent right now. */
  cameraLive: boolean;
  micLive: boolean;
  /** The viewer chose to watch / listen to the opponent (default off each game). */
  watching: boolean;
  remoteAudioMuted: boolean;
  tier: VideoTier;
  bars: Bars;
  /** True while the network guard has paused our video. */
  degraded: boolean;
  permission: { camera: PermissionState; microphone: PermissionState };
  reaction: ReactionEvent | null;
  /** Short, human sentence for the panel; null when nothing to say. */
  notice: string | null;
  /** Bumped when a video surface (ours or theirs) appears / changes so the tile re-reads it. */
  videoRev: number;
};

export function initialMediaState(): MediaState {
  return {
    phase: 'idle',
    unavailableReason: null,
    ready: false,
    standby: true,
    remote: { present: false, cameraOn: false, micOn: false, speaking: false },
    wantCamera: false,
    wantMic: false,
    cameraLive: false,
    micLive: false,
    watching: false,
    remoteAudioMuted: false,
    tier: 'normal',
    bars: 2,
    degraded: false,
    permission: { camera: 'undetermined', microphone: 'undetermined' },
    reaction: null,
    notice: null,
    videoRev: 0,
  };
}

// ---- Transport: the only thing that knows about WebRTC / LiveKit -------------------------------------------------

export type TokenResult = { token: string; url: string };

export type DisconnectInfo = {
  /** Retrying cannot help (kicked, joined from another device, room closed on purpose). */
  permanent: boolean;
  reason: string;
};

export type TransportEvents = {
  onConnected: () => void;
  onReconnecting: () => void;
  onReconnected: () => void;
  onDisconnected: (info: DisconnectInfo) => void;
  onQuality: (q: NetQuality) => void;
  onRemote: (r: RemoteInfo) => void;
  onReaction: (id: ReactionId) => void;
  /** Our or their video surface changed (track published/subscribed/ended). */
  onVideoChanged: () => void;
  /** What the phone says our camera / microphone are doing (they can be stopped by the OS behind our back). */
  onLocalMedia: (cameraOn: boolean, micOn: boolean) => void;
};

/** Opaque reference to a video the UI can draw (see components/media/VideoSurface). */
export type VideoHandle = { key: string; ref: unknown; mirror: boolean };

export interface Transport {
  connect(args: TokenResult, events: TransportEvents): Promise<void>;
  disconnect(): Promise<void>;
  setCamera(on: boolean, profile: VideoProfile): Promise<void>;
  setMicrophone(on: boolean): Promise<void>;
  /** Subscribe to / drop the opponent's camera and microphone (nothing is received until the viewer asks). */
  setWatching(on: boolean): Promise<void>;
  setRemoteAudioMuted(muted: boolean): void;
  sendReaction(id: ReactionId): Promise<void>;
  startAudio(): Promise<void>;
  stopAudio(): Promise<void>;
  getVideo(which: 'local' | 'remote'): VideoHandle | null;
}

export type PermissionsApi = {
  check(kind: PermissionKind): Promise<PermissionState>;
  request(kind: PermissionKind): Promise<PermissionState>;
  openSettings(): Promise<void>;
};

export class TokenError extends Error {
  status: number;
  /** Worth trying again (network trouble, 5xx, 429)? 401/403/404 are not. */
  retryable: boolean;
  constructor(message: string, status: number, retryable: boolean) {
    super(message);
    this.name = 'TokenError';
    this.status = status;
    this.retryable = retryable;
  }
}
