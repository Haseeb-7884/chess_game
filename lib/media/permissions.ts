// Camera / microphone permission, the way Google Play and the App Store expect it:
//  - nothing is requested at install, app start, or game start; only after the player taps the camera / mic button
//    AND agrees on our own short "why" screen (components/media/useMediaActions);
//  - camera and microphone are separate requests, so voice-only works when the camera is declined;
//  - a refusal is final for that game; a permanent refusal points the player to the system Settings instead of a
//    dialog that can no longer appear.
// expo-camera supplies both requests (it is already part of the app for the QR scanner, so no new native code).
import { Linking } from 'react-native';
import type { PermissionKind, PermissionState, PermissionsApi } from './types';

type Response = { status?: string; granted?: boolean; canAskAgain?: boolean };
type CameraApi = {
  getCameraPermissionsAsync: () => Promise<Response>;
  requestCameraPermissionsAsync: () => Promise<Response>;
  getMicrophonePermissionsAsync: () => Promise<Response>;
  requestMicrophonePermissionsAsync: () => Promise<Response>;
};

let api: CameraApi | null | undefined;
function camera(): CameraApi | null {
  if (api !== undefined) return api;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    api = (require('expo-camera') as { Camera: CameraApi }).Camera ?? null;
  } catch {
    api = null;
  }
  return api;
}

function toState(r: Response): PermissionState {
  if (r.granted || r.status === 'granted') return 'granted';
  if (r.status === 'undetermined') return 'undetermined';
  return r.canAskAgain === false ? 'blocked' : 'denied';
}

export const permissionsApi: PermissionsApi = {
  async check(kind: PermissionKind) {
    const c = camera();
    if (!c) return 'blocked';
    return toState(await (kind === 'camera' ? c.getCameraPermissionsAsync() : c.getMicrophonePermissionsAsync()));
  },
  async request(kind: PermissionKind) {
    const c = camera();
    if (!c) return 'blocked';
    return toState(await (kind === 'camera' ? c.requestCameraPermissionsAsync() : c.requestMicrophonePermissionsAsync()));
  },
  async openSettings() {
    await Linking.openSettings();
  },
};
