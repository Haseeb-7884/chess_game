// Public entry of the media module. GameScreen only imports `useMatchMedia` from components/media; this builds the
// real session (with the phone-side dependencies filled in).
import { MediaSession } from './session';
import { fetchMediaToken } from './token';
import { permissionsApi } from './permissions';
import { createTransport } from './transport';

/** Set EXPO_PUBLIC_MEDIA_ENABLED=false in .env to switch the whole feature off without touching code. */
export const mediaEnabled = process.env.EXPO_PUBLIC_MEDIA_ENABLED !== 'false' && !!process.env.EXPO_PUBLIC_SUPABASE_URL;

export function createMediaSession(): MediaSession {
  return new MediaSession({
    configured: mediaEnabled,
    createTransport,
    getToken: fetchMediaToken,
    permissions: permissionsApi,
  });
}

export { MediaSession } from './session';
export type { MediaState } from './types';
