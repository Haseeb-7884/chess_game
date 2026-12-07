import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createMediaSession, mediaEnabled } from '../../lib/media';
import { DEFAULT_PREFS, loadMediaPrefs, saveMediaPrefs, type BubblePrefs, type MediaPrefs } from '../../lib/media/prefs';
import type { MediaSession } from '../../lib/media/session';
import { FloatingMedia } from './FloatingMedia';
import { MediaBoundary } from './MediaBoundary';
import { MediaHeaderButton } from './MediaHeaderButton';

type Options = {
  gameId?: string;
  /** A real game against a person is in progress (not practice, not finished). */
  live: boolean;
  online: boolean;
  appActive: boolean;
  powerSaver: boolean;
  opponentId?: string | null;
  opponentName: string;
  opponentInitial: string;
  opponentColor?: string | null;
  selfInitial: string;
  selfColor?: string | null;
};

type Result = {
  /** Put in the game header, next to the sound button. */
  headerButton: ReactNode;
  /** Render once inside the game screen, on top of the game (the floating, draggable, minimizable window). It never squeezes the board. */
  overlay: ReactNode;
};

const NOTHING: Result = { headerButton: null, overlay: null };

/**
 * The only thing the game screen touches in the media module. It owns one MediaSession per game screen and hands
 * back two things to place. It deliberately does NOT subscribe to media state, so connection / quality / video
 * changes re-render only the small media components - never the board.
 *
 * Where live media cannot run (Expo Go, a browser without WebRTC or on an insecure page, feature switched off) the
 * session reports itself unavailable and both results stay empty.
 */
export function useMatchMedia(o: Options): Result {
  const supported = mediaEnabled;
  const sessionRef = useRef<MediaSession | null>(null);
  if (supported && !sessionRef.current) sessionRef.current = createMediaSession(); // no I/O: just an object
  const session = sessionRef.current;

  const [open, setOpen] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const prefsRef = useRef<MediaPrefs>(DEFAULT_PREFS);

  // Remember where the floating window was left (and whether it is the small bubble) on this device.
  const saveBubble = (bubble: BubblePrefs) => {
    prefsRef.current = { ...prefsRef.current, bubble };
    saveMediaPrefs(prefsRef.current);
  };

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    loadMediaPrefs().then((p) => {
      if (cancelled) return;
      prefsRef.current = p;
      setPrefsLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [supported]);

  // Start / stop with the game. The cleanup releases the camera, microphone, audio session and room.
  const { gameId, live, opponentId } = o;
  const opponentIdRef = useRef(opponentId);
  opponentIdRef.current = opponentId;
  useEffect(() => {
    if (!session || !prefsLoaded || !gameId || !live) return;
    const blocked = !!opponentIdRef.current && prefsRef.current.blocked.includes(opponentIdRef.current);
    session.start(gameId, { standby: prefsRef.current.standby, blocked });
    return () => {
      session.stop();
      setOpen(false);
    };
  }, [session, prefsLoaded, gameId, live]);

  // The opponent's profile arrives a moment after the game: apply a stored block as soon as we know who they are.
  useEffect(() => {
    if (!session || !prefsLoaded || !opponentId) return;
    if (prefsRef.current.blocked.includes(opponentId)) session.setBlocked(true);
  }, [session, prefsLoaded, opponentId]);

  useEffect(() => {
    session?.setForeground(o.appActive);
  }, [session, o.appActive]);
  useEffect(() => {
    session?.setOnline(o.online);
  }, [session, o.online]);
  useEffect(() => {
    session?.setPowerSaver(o.powerSaver);
  }, [session, o.powerSaver]);
  useEffect(() => {
    return () => session?.dispose();
  }, [session]);

  if (!session || !live) return NOTHING;

  return {
    headerButton: (
      <MediaBoundary>
        <MediaHeaderButton session={session} open={open} onPress={() => setOpen((v) => !v)} />
      </MediaBoundary>
    ),
    overlay: open ? (
      <MediaBoundary onError={() => setOpen(false)}>
        <FloatingMedia
          session={session}
          gameId={o.gameId}
          opponentId={o.opponentId}
          opponentName={o.opponentName}
          opponentInitial={o.opponentInitial}
          opponentColor={o.opponentColor}
          selfInitial={o.selfInitial}
          selfColor={o.selfColor}
          initial={prefsRef.current.bubble}
          onChange={saveBubble}
        />
      </MediaBoundary>
    ) : null,
  };
}
