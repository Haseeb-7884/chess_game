import { useSyncExternalStore } from 'react';
import type { MediaSession } from '../../lib/media/session';
import type { MediaState } from '../../lib/media/types';

/** Subscribes a component to one media session. Only components that call this re-render on media changes. */
export function useMediaState(session: MediaSession): MediaState {
  return useSyncExternalStore(session.subscribe, session.getState, session.getState);
}
