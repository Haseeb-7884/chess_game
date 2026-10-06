import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchGame, fetchIncomingChallenges, fetchSentChallenges, subscribeToChallenges, type GameRow } from './game';
import { usePowerSaver } from './power';
import { fetchProfile, type Profile } from './profile';
import { useAppActive } from './useAppState';

export type ChallengeInbox = {
  incoming: GameRow[];
  sent: GameRow[];
  /** Profiles by user id: the challenger for incoming rows, the invitee for sent rows. */
  profiles: Record<string, Profile | null>;
  refresh: () => Promise<void>;
};

// Realtime pushes changes instantly; this poll is only a safety net, so it is slow, it stops while the
// app is in the background, and it slows down further in battery-saver mode.
const POLL_MS = 30000;
const POLL_MS_SAVER = 60000;

function sameRows(a: GameRow[], b: GameRow[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((row, i) => row.id === b[i].id && row.status === b[i].status && row.updated_at === b[i].updated_at);
}

/**
 * Single source of truth for pending challenges (received + sent). Realtime pushes trigger a
 * refresh, and a slow poll backs it up so nothing depends on realtime delivery. When a challenge
 * I sent turns into a started game (my friend accepted), onAccepted fires so the app can take
 * me straight into it.
 */
export function useChallenges(userId: string | undefined, onAccepted: (game: GameRow) => void): ChallengeInbox {
  const [incoming, setIncoming] = useState<GameRow[]>([]);
  const [sent, setSent] = useState<GameRow[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile | null>>({});
  const appActive = useAppActive();
  const powerSaver = usePowerSaver();

  const profilesRef = useRef(profiles);
  profilesRef.current = profiles;
  const sentIdsRef = useRef<Set<string>>(new Set());
  const onAcceptedRef = useRef(onAccepted);
  onAcceptedRef.current = onAccepted;

  const refresh = useCallback(async () => {
    if (!userId) return;
    const [inc, snt] = await Promise.all([fetchIncomingChallenges(userId), fetchSentChallenges(userId)]);
    // Skip the state update when nothing changed so a no-op poll doesn't re-render the whole app.
    setIncoming((prev) => (sameRows(prev, inc) ? prev : inc));
    setSent((prev) => (sameRows(prev, snt) ? prev : snt));

    // A challenge I sent that is no longer "waiting": accepted (game now active) or declined/cancelled (gone).
    const nowIds = new Set(snt.map((g) => g.id));
    for (const id of sentIdsRef.current) {
      if (nowIds.has(id)) continue;
      const game = await fetchGame(id);
      if (game && game.status === 'active' && (game.white_id === userId || game.black_id === userId)) {
        onAcceptedRef.current(game);
      }
    }
    sentIdsRef.current = nowIds;

    const needed = new Set<string>();
    inc.forEach((g) => needed.add(g.white_id));
    snt.forEach((g) => g.invited_id && needed.add(g.invited_id));
    const missing = [...needed].filter((id) => !(id in profilesRef.current));
    if (missing.length > 0) {
      const fetched = await Promise.all(missing.map(async (id) => [id, await fetchProfile(id)] as const));
      setProfiles((prev) => ({ ...prev, ...Object.fromEntries(fetched) }));
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setIncoming([]);
      setSent([]);
      sentIdsRef.current = new Set();
      return;
    }
    if (!appActive) return; // backgrounded: no polling, no socket work - resync on return
    refresh();
    const unsubscribe = subscribeToChallenges(userId, () => {
      refresh();
    });
    const timer = setInterval(refresh, powerSaver ? POLL_MS_SAVER : POLL_MS);
    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, [userId, refresh, appActive, powerSaver]);

  return { incoming, sent, profiles, refresh };
}
