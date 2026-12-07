// Camera / microphone permission in a browser. Same rules as on the phone (lib/media/permissions.ts):
//  - never asked on page load or game start; only after the player taps the camera / mic button AND agrees on our
//    own "why" screen;
//  - camera and microphone are separate requests, so voice-only works;
//  - a refusal is final for that game. When the browser itself is blocking the site (the player chose "Block", or
//    dismissed the prompt too often) it will not show a prompt any more, so the panel explains how to allow it.
// The request is a throw-away getUserMedia call whose tracks are stopped at once; the real capture starts afterwards.
import type { PermissionKind, PermissionState, PermissionsApi } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
function mediaDevices(): any {
  try {
    return (navigator as any).mediaDevices ?? null;
  } catch {
    return null;
  }
}

async function query(kind: PermissionKind): Promise<PermissionState> {
  try {
    const status = await (navigator as any).permissions.query({ name: kind });
    if (status.state === 'granted') return 'granted';
    if (status.state === 'denied') return 'blocked';
    return 'undetermined';
  } catch {
    // Safari / older browsers cannot be asked in advance: the first real request will tell.
    return 'undetermined';
  }
}

export const permissionsApi: PermissionsApi = {
  check: (kind) => query(kind),
  async request(kind) {
    const md = mediaDevices();
    if (!md?.getUserMedia) return 'blocked';
    let stream: any = null;
    try {
      stream = await md.getUserMedia(kind === 'camera' ? { video: true } : { audio: true });
      return 'granted';
    } catch (err) {
      const name = (err as { name?: string } | null)?.name ?? '';
      // No device / device busy is not a permission problem; the session reports "stays off" and the game goes on.
      if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'denied';
      const now = await query(kind);
      return now === 'blocked' ? 'blocked' : 'denied';
    } finally {
      try {
        stream?.getTracks().forEach((t: { stop(): void }) => t.stop());
      } catch {
        // ignore
      }
    }
  },
  async openSettings() {
    // A web page cannot open the browser's site settings; the dialog tells the player where to look.
  },
};
