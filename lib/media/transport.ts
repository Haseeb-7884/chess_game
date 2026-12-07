// The browser side of the LiveKit (WebRTC) adapter. (Metro picks transport.native.ts on iOS / Android instead.)
//
//  * Browsers already have WebRTC, so nothing is registered; the shared adapter in livekitTransport.ts does the work.
//  * livekit-client is fetched only when a live game actually connects (a dynamic import: Metro puts it in its own
//    file), so the page, the lobby and every other screen never pay for it.
//  * Camera / microphone need a secure page (https or localhost). On an insecure page, or in a browser without
//    WebRTC, createTransport() returns null: the feature stays hidden and the game is unaffected.
//  * Remote audio must be attached to an <audio> element to be heard; they live in one hidden container that is
//    removed again when the call ends.
import { LiveKitTransport, type PlatformHooks } from './livekitTransport';
import type { ReactionId, TokenResult, Transport, TransportEvents, VideoHandle, VideoProfile } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** True when this page can capture and send media (secure context + WebRTC + getUserMedia). */
export function webMediaSupported(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof document !== 'undefined' &&
      (window as any).isSecureContext !== false &&
      typeof (window as any).RTCPeerConnection !== 'undefined' &&
      !!(navigator as any).mediaDevices?.getUserMedia
    );
  } catch {
    return false;
  }
}

export function createTransport(): Transport | null {
  return webMediaSupported() ? new WebTransport() : null;
}

const HOLDER_ID = 'cv-media-audio';

function holder(): HTMLElement {
  let el = document.getElementById(HOLDER_ID);
  if (!el) {
    el = document.createElement('div');
    el.id = HOLDER_ID;
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none';
    document.body.appendChild(el);
  }
  return el;
}

const webHooks: PlatformHooks = {
  async startAudio(room: any) {
    // Browsers only play sound after a tap on the page; the "Watch" tap is that gesture. If the browser still says no,
    // the video works and the next tap retries - never an error for the player.
    try {
      await room?.startAudio?.();
    } catch {
      // ignore
    }
  },
  async stopAudio() {
    // nothing to release: remote audio elements are removed when their track goes away or the call ends
  },
  muteAudio(pub: any, muted: boolean) {
    pub?.track?.setVolume?.(muted ? 0 : 1);
  },
  trackSubscribed(track: any) {
    if (track?.kind !== 'audio') return;
    const el = track.attach() as HTMLMediaElement;
    el.setAttribute('data-cv', 'remote-audio');
    holder().appendChild(el);
  },
  trackUnsubscribed(track: any) {
    if (track?.kind !== 'audio') return;
    for (const el of track.detach() as HTMLElement[]) el.remove();
  },
  closed() {
    try {
      document.getElementById(HOLDER_ID)?.remove();
    } catch {
      // ignore
    }
  },
};

/**
 * Loads livekit-client on first connect, then behaves exactly like the shared adapter. Calls made before that
 * (mute, watch, camera...) fail with "not connected", which MediaSession already handles.
 */
class WebTransport implements Transport {
  private inner: LiveKitTransport | null = null;
  private muted = false;

  async connect(args: TokenResult, events: TransportEvents): Promise<void> {
    let client: any;
    try {
      // @ts-ignore - resolves once `npm install` has fetched the package; this keeps type-checking green before that
      client = await import('livekit-client');
    } catch {
      throw new Error('livekit-client is not available');
    }
    const inner = new LiveKitTransport({ client }, webHooks);
    this.inner = inner;
    inner.setRemoteAudioMuted(this.muted);
    await inner.connect(args, events);
  }

  async disconnect(): Promise<void> {
    const inner = this.inner;
    this.inner = null;
    if (inner) await inner.disconnect();
    else webHooks.closed?.();
  }

  private need(): LiveKitTransport {
    if (!this.inner) throw new Error('not connected');
    return this.inner;
  }
  async setCamera(on: boolean, profile: VideoProfile): Promise<void> {
    await this.need().setCamera(on, profile);
  }
  async setMicrophone(on: boolean): Promise<void> {
    await this.need().setMicrophone(on);
  }
  async setWatching(on: boolean): Promise<void> {
    await this.need().setWatching(on);
  }
  setRemoteAudioMuted(muted: boolean): void {
    this.muted = muted;
    this.inner?.setRemoteAudioMuted(muted);
  }
  async sendReaction(id: ReactionId): Promise<void> {
    await this.need().sendReaction(id);
  }
  async startAudio(): Promise<void> {
    await this.need().startAudio();
  }
  async stopAudio(): Promise<void> {
    if (this.inner) await this.inner.stopAudio();
  }
  getVideo(which: 'local' | 'remote'): VideoHandle | null {
    return this.inner ? this.inner.getVideo(which) : null;
  }
}
