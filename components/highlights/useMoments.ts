import { useEffect, useMemo, useRef, useState } from 'react';
import { analyseMovesAsync } from '../../lib/engine';
import { detectMoments, findSwings, mergeMoments, positionMoment, prioritizeFor, type Moment } from '../../lib/highlights/detect';

const MAX_CARDS = 6;

/**
 * The cards on offer for a finished game: the instant ones (checkmate, sacrifice, queen / rook won, promotion, ...) at
 * once, then - while the sheet is open - the engine's biggest evaluation swings are added when found (a few seconds at
 * most, in the background; it never blocks the screen).
 */
export function useMoments(opts: { pgn: string; me: 'w' | 'b'; initialPly?: number; active: boolean }) {
  const { pgn, me, initialPly, active } = opts;
  const [swings, setSwings] = useState<Moment[]>([]);
  const [searching, setSearching] = useState(false);

  const base = useMemo(() => detectMoments(pgn), [pgn]);
  const here = useMemo(() => (initialPly && initialPly > 0 ? positionMoment(pgn, initialPly) : null), [pgn, initialPly]);

  const abort = useRef(false);
  useEffect(() => {
    setSwings([]);
    if (!active || !pgn) return;
    abort.current = false;
    setSearching(true);
    findSwings(
      pgn,
      async (fen) => {
        const scores = await analyseMovesAsync({ fen }, { maxDepth: 3, timeMs: 40, shouldAbort: () => abort.current });
        return scores.length > 0 ? scores[0].score : null;
      },
      { shouldAbort: () => abort.current }
    )
      .then((found) => {
        if (!abort.current) setSwings(found);
      })
      .catch(() => {})
      .finally(() => {
        if (!abort.current) setSearching(false);
      });
    return () => {
      abort.current = true;
      setSearching(false);
    };
  }, [pgn, active]);

  const moments = useMemo(() => {
    const list = prioritizeFor(mergeMoments(base, swings), me, MAX_CARDS);
    // The position the player is looking at is always on offer, even when better cards fill the list.
    return here && !list.some((m) => m.ply === here.ply) ? [...list, here] : list;
  }, [base, swings, me, here]);

  /** From the replay screen the card should start on the position the player is looking at, unless that is the end. */
  const startId = useMemo(() => {
    if (initialPly && initialPly > 0) {
      const at = moments.find((m) => m.ply === initialPly);
      const lastPly = base.length ? Math.max(...base.map((m) => m.ply)) : 0;
      if (at && initialPly < lastPly) return at.id;
    }
    return moments[0]?.id ?? null;
  }, [moments, base, initialPly]);

  return { moments, searching, startId };
}
