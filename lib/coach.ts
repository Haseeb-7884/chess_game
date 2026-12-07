import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import { analyseMovesAsync, mateIn, type EngineMove, type MoveScore } from './engine';

/**
 * Zeno: the app's chess coach. Everything the engine "says" is produced here, in plain English:
 * what its own moves are for, whether yours was good, why a mistake is a mistake, and hints.
 * Pure logic (no React) so it can be tested offline.
 */
export { ENGINE_NAME, ENGINE_TAGLINE } from './brand';

const VAL: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const PIECE_NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

const pick = <T,>(items: T[], rng: () => number = Math.random): T => items[Math.floor(rng() * items.length)];

// ── Judging a move ─────────────────────────────────────────────────────────────

export type Verdict = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';
export type Judgement = { verdict: Verdict; loss: number; best: MoveScore; played: MoveScore };

/** Centipawns, with mate scores mapped far outside the normal range (faster mate = bigger). */
export function soft(score: number): number {
  const m = mateIn(score);
  if (m === null) return Math.max(-1500, Math.min(1500, score));
  return m > 0 ? 3000 - m : -3000 - m;
}

type MoveLike = { from: string; to: string; promotion?: string };
export const sameMove = (a: MoveLike, b: MoveLike) =>
  a.from === b.from && a.to === b.to && (a.promotion ?? '') === (b.promotion ?? '');

/** Compares the move that was played with the best one found by the analysis (best first). */
export function judgeMove(scores: MoveScore[], played: MoveLike): Judgement | null {
  if (scores.length === 0) return null;
  const best = scores[0];
  const p = scores.find((s) => sameMove(s.move, played));
  if (!p) return null;
  const sb = soft(best.score);
  const sp = soft(p.score);
  let loss = Math.max(0, sb - sp);
  // Already winning (or already lost) whatever happens: don't nag about move order.
  if (sb > 900 && sp > 900) loss = Math.min(loss, 60);
  if (sb < -900 && sp < -900) loss = Math.min(loss, 60);
  const verdict: Verdict = loss <= 20 ? 'best' : loss <= 70 ? 'good' : loss <= 150 ? 'inaccuracy' : loss <= 300 ? 'mistake' : 'blunder';
  return { verdict, loss, best, played: p };
}

// ── Describing a move in words ────────────────────────────────────────────────

const sanOf = (fen: string, m: MoveLike): string => {
  try {
    return new Chess(fen).move({ from: m.from, to: m.to, promotion: m.promotion as PieceSymbol | undefined }).san;
  } catch {
    return `${m.from}-${m.to}`;
  }
};
export { sanOf };

function enemyTargets(g: Chess, mover: 'w' | 'b', from: Square): { sq: Square; type: PieceSymbol; hanging: boolean }[] {
  const out: { sq: Square; type: PieceSymbol; hanging: boolean }[] = [];
  const opp = mover === 'w' ? 'b' : 'w';
  for (const row of g.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== opp) continue;
      if (!g.attackers(cell.square, mover).includes(from)) continue;
      out.push({ sq: cell.square, type: cell.type, hanging: g.attackers(cell.square, opp).length === 0 });
    }
  }
  return out;
}

/** Short reasons ("develops the knight", "attacks the pawn on e5") for one move, most important first. */
export function moveReasons(fenBefore: string, m: MoveLike, max = 2): string[] {
  let before: Chess;
  let g: Chess;
  let mv: Move;
  try {
    before = new Chess(fenBefore);
    g = new Chess(fenBefore);
    mv = g.move({ from: m.from, to: m.to, promotion: m.promotion as PieceSymbol | undefined });
  } catch {
    return [];
  }
  const mover = mv.color;
  const opp = mover === 'w' ? 'b' : 'w';
  if (g.isCheckmate()) return ['delivers checkmate'];
  const out: string[] = [];
  const piece = PIECE_NAME[mv.piece];

  if (mv.isKingsideCastle() || mv.isQueensideCastle()) out.push('castles: the king gets safe and the rook joins in');
  if (mv.promotion) out.push(`promotes the pawn to a ${PIECE_NAME[mv.promotion]}`);
  if (mv.captured) {
    const cap = PIECE_NAME[mv.captured];
    const recapture = g.attackers(mv.to, opp).length > 0;
    if (!recapture) out.push(`wins the ${cap} on ${mv.to} (it was unprotected)`);
    else if (VAL[mv.captured] > VAL[mv.piece]) out.push(`wins a ${cap} for a ${piece}`);
    else if (VAL[mv.captured] === VAL[mv.piece]) out.push(`trades the ${piece} for a ${cap}`);
    else out.push(`takes the ${cap} on ${mv.to}`);
  }
  if (g.isCheck()) out.push('gives check');

  // What the moved piece now attacks.
  const attackedBefore = new Set(enemyTargets(before, mover, mv.from).map((t) => t.sq));
  const targets = enemyTargets(g, mover, mv.to).filter(
    (t) => t.type !== 'k' && !attackedBefore.has(t.sq) && (t.hanging || VAL[t.type] > VAL[mv.piece])
  );
  const forkTargets = enemyTargets(g, mover, mv.to).filter((t) => t.type === 'k' || t.hanging || VAL[t.type] >= VAL[mv.piece]);
  if (!mv.captured && forkTargets.length >= 2 && (g.isCheck() || targets.length >= 1)) {
    out.push(`forks the ${forkTargets.map((t) => PIECE_NAME[t.type]).slice(0, 2).join(' and the ')}`);
  } else if (targets.length > 0) {
    const t = targets.sort((a, b) => VAL[b.type] - VAL[a.type])[0];
    out.push(`attacks the ${PIECE_NAME[t.type]} on ${t.sq}${t.hanging ? ' (it has no protection)' : ''}`);
  }

  // A quiet move that sets up checkmate next turn.
  if (!g.isCheck() && out.length < max) {
    try {
      const parts = g.fen().split(' ');
      parts[1] = mover;
      parts[3] = '-';
      const probe = new Chess(parts.join(' '));
      if (probe.moves().some((s) => s.endsWith('#'))) out.push('threatens checkmate next move');
    } catch {
      // not a valid position to probe
    }
  }

  // Saving a piece that was under attack.
  const wasAttacked = before.attackers(mv.from, opp).length > 0;
  const nowSafe = g.attackers(mv.to, opp).length === 0;
  if (wasAttacked && nowSafe && !mv.captured) out.push(`moves the ${piece} out of danger`);

  const rank = mover === 'w' ? '1' : '8';
  if ((mv.piece === 'n' || mv.piece === 'b') && mv.from.endsWith(rank)) {
    out.push(mv.piece === 'n' ? 'develops the knight toward the centre' : 'develops the bishop and opens its diagonal');
  }
  if (mv.piece === 'p') {
    if (['e4', 'd4', 'e5', 'd5'].includes(mv.to)) out.push('claims a key centre square');
    else if (['c4', 'c5', 'f4', 'f5'].includes(mv.to)) out.push('fights for the centre from the side');
  }
  if (mv.piece === 'r' && !mv.captured && out.length === 0) out.push('puts the rook on a more active square');
  if (mv.piece === 'q' && out.length === 0) out.push('brings the queen into play');
  if (mv.piece === 'k' && out.length === 0) out.push('tidies up the king');
  if (mv.piece === 'p' && out.length === 0) {
    const f = mv.to[0];
    if ((f === 'b' || f === 'g') && (mv.to[1] === '3' || mv.to[1] === '6')) out.push('prepares to fianchetto the bishop');
    else if (f === 'd' || f === 'e') out.push('opens lines for the bishop and the queen');
    else if (f === 'c' || f === 'f') out.push('opens a diagonal for the bishop');
    else out.push('gains space on the wing');
  }
  if (out.length === 0) out.push(`improves the ${piece}`);
  return out.slice(0, max);
}

const joinReasons = (r: string[]) => (r.length <= 1 ? (r[0] ?? '') : `${r[0]} and ${r[1]}`);

// ── What Zeno says ─────────────────────────────────────────────────────────────

/** Zeno explains the move it just played. `book` is the opening name when it was a book move. */
export function zenoMoveText(fenBefore: string, m: MoveLike, book?: string | null): string {
  const san = sanOf(fenBefore, m);
  const why = joinReasons(moveReasons(fenBefore, m));
  if (book) return `${san}: a book move from the ${book}. It ${why}.`;
  return `I played ${san}. It ${why}.`;
}

const PRAISE_BEST = ['Excellent!', 'That’s exactly what I’d play.', 'Great move!', 'Spot on.'];
const PRAISE_GOOD = ['Good move.', 'Solid choice.', 'Nice.', 'That works well.'];

export type CoachReport = {
  verdict: Verdict;
  headline: string;
  detail: string;
  /** The move Zeno would have played (null when the verdict is "best"). */
  better: EngineMove | null;
};

/**
 * Builds feedback on the player's move. `scoresBefore` is the analysis of the position the move
 * was played from. A mistake triggers one extra short search to find what the opponent can now do.
 */
export async function coachReport(
  fenBefore: string,
  played: MoveLike,
  scoresBefore: MoveScore[],
  opts: { rng?: () => number; shouldAbort?: () => boolean; quick?: boolean; bookName?: string | null } = {}
): Promise<CoachReport | null> {
  const j = judgeMove(scoresBefore, played);
  if (!j) return null;
  const rng = opts.rng ?? Math.random;
  const playedSan = sanOf(fenBefore, played);
  const bestSan = sanOf(fenBefore, j.best.move);
  const mine = joinReasons(moveReasons(fenBefore, played));

  const lead = opts.bookName ? `${playedSan}: a book move in the ${opts.bookName}. It` : `${playedSan}: it`;
  if (j.verdict === 'best') {
    return { verdict: 'best', headline: pick(PRAISE_BEST, rng), detail: `${lead} ${mine}.`, better: null };
  }
  if (j.verdict === 'good') {
    const extra = sameMove(j.best.move, played) ? '' : ` ${bestSan} was a shade stronger, but this is fine.`;
    return { verdict: 'good', headline: pick(PRAISE_GOOD, rng), detail: `${lead} ${mine}.${extra}`, better: null };
  }
  const bestWhy = joinReasons(moveReasons(fenBefore, j.best.move));
  if (j.verdict === 'inaccuracy') {
    return {
      verdict: 'inaccuracy',
      headline: 'Playable, but there was better.',
      detail: `${bestSan} was stronger: it ${bestWhy}.`,
      better: j.best.move,
    };
  }

  // Mistake / blunder: find the punishment.
  let punish = '';
  if (!opts.quick) {
    try {
      const g = new Chess(fenBefore);
      g.move({ from: played.from, to: played.to, promotion: played.promotion as PieceSymbol | undefined });
      if (!g.isGameOver()) {
        const replies = await analyseMovesAsync(
          { fen: g.fen() },
          { maxDepth: 3, timeMs: 250, shouldAbort: opts.shouldAbort }
        );
        const reply = replies[0];
        if (reply) {
          const replySan = sanOf(g.fen(), reply.move);
          const replyWhy = joinReasons(moveReasons(g.fen(), reply.move));
          const m = mateIn(reply.score);
          punish =
            m !== null && m > 0
              ? `${replySan} would give the opponent a forced checkmate.`
              : `${replySan} now works for the opponent: it ${replyWhy}.`;
        }
      }
    } catch {
      // keep the generic text
    }
  }
  const head = j.verdict === 'blunder' ? 'Careful: that is a blunder.' : 'That’s a mistake.';
  return {
    verdict: j.verdict,
    headline: head,
    detail: `${punish ? punish + ' ' : ''}Better was ${bestSan}: it ${bestWhy}.`.trim(),
    better: j.best.move,
  };
}

// ── Hints ────────────────────────────────────────────────────────────────────────

export function hintText(fen: string, best: MoveLike, level: 1 | 2): string {
  const g = new Chess(fen);
  const piece = g.get(best.from as Square);
  if (level === 1) {
    if (!piece) return 'Think about the most active move.';
    return `Look at your ${PIECE_NAME[piece.type]} on ${best.from}.`;
  }
  const san = sanOf(fen, best);
  return `Try ${san}: it ${joinReasons(moveReasons(fen, best))}.`;
}

// ── Stalemate & mate vocabulary shared with the puzzles ────────────────────────────

export const STALEMATE_EXPLAINER =
  'Stalemate: the player to move is NOT in check but has no legal move. The game is an instant draw. If you are winning, never take away the last legal move unless it is checkmate.';
