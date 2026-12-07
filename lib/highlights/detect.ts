import { Chess, type Color, type PieceSymbol } from 'chess.js';

// Finds the moments of a finished game that are worth sharing: checkmate, a sacrifice that leads to mate, winning a queen or
// a rook, a big evaluation swing, a promotion. Pure logic (no React, no network) so it is unit-tested in Node.
//
//   detectMoments(pgn)            instant - everything that only needs the moves and the material count
//   findSwings(pgn, analyse)      slower - uses the engine to find the moves that swung the evaluation

export type MomentKind =
  | 'checkmate'
  | 'sacrifice'
  | 'queen_win'
  | 'rook_win'
  | 'swing'
  | 'promotion'
  | 'stalemate'
  | 'final'
  | 'position';

export type Moment = {
  /** Stable id: `${kind}-${ply}`. */
  id: string;
  kind: MomentKind;
  /** 1-based ply (half-move) the card is about; 0 = the starting position. */
  ply: number;
  /** Position after that ply. */
  fen: string;
  from: string;
  to: string;
  san: string;
  /** Who played the move. */
  color: Color;
  /** Big title on the card, e.g. "CHECKMATE!". */
  headline: string;
  /** One line under it, e.g. "Move 17 · Rd8#". */
  detail: string;
  /** Higher = more shareable (used to rank). */
  score: number;
  /** For an evaluation swing: the side whose position got better (the mover is not always the one who benefits). */
  favors?: Color;
  /** A king to ring on the board: mated (red, filled) or in check (red ring). */
  alertSquare?: string;
  alert?: 'mate' | 'check';
};

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const SCORE = {
  checkmate: 100,
  sacrifice: 92,
  queen_win: 80,
  rook_win: 62,
  stalemate: 55,
  promotion: 45,
  final: 10,
  position: 5,
} as const;

type Ply = {
  ply: number;
  color: Color;
  san: string;
  from: string;
  to: string;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  fen: string;
  /** White minus black material (in pawns) after this ply. */
  material: number;
  check: boolean;
  mate: boolean;
};

function materialOf(chess: Chess): number {
  let total = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (sq) total += (sq.color === 'w' ? 1 : -1) * VALUE[sq.type];
    }
  }
  return total;
}

type Replay = { start: string; startMaterial: number; plies: Ply[] };

/** Plays the PGN through and records what the detectors need. Empty for a blank / invalid PGN. */
function replayAll(pgn: string | null | undefined): Replay {
  const empty: Replay = { start: new Chess().fen(), startMaterial: 0, plies: [] };
  if (!pgn || !pgn.trim()) return empty;
  try {
    const loaded = new Chess();
    loaded.loadPgn(pgn);
    const verbose = loaded.history({ verbose: true });
    const startHeader = loaded.header().FEN;
    const chess = startHeader ? new Chess(startHeader) : new Chess();
    const out: Replay = { start: chess.fen(), startMaterial: materialOf(chess), plies: [] };
    verbose.forEach((m, i) => {
      chess.move({ from: m.from, to: m.to, promotion: m.promotion });
      out.plies.push({
        ply: i + 1,
        color: m.color,
        san: m.san,
        from: m.from,
        to: m.to,
        captured: m.captured,
        promotion: m.promotion,
        fen: m.after,
        material: materialOf(chess),
        check: chess.inCheck(),
        mate: chess.isCheckmate(),
      });
    });
    return out;
  } catch {
    return empty;
  }
}

/** The plies of a PGN (empty for a blank / invalid one). */
export function replay(pgn: string | null | undefined): Ply[] {
  return replayAll(pgn).plies;
}

const fullMove = (ply: number) => Math.ceil(ply / 2);
/** "Move 17 · Rd8#" */
const detailFor = (p: Ply, extra?: string) => `Move ${fullMove(p.ply)} · ${p.san}${extra ? ` · ${extra}` : ''}`;

function kingSquare(fen: string, color: Color): string | undefined {
  try {
    const chess = new Chess(fen);
    for (const row of chess.board()) {
      for (const sq of row) if (sq && sq.type === 'k' && sq.color === color) return sq.square;
    }
  } catch {
    /* fall through */
  }
  return undefined;
}

function moment(kind: MomentKind, p: Ply, headline: string, detail: string, score: number): Moment {
  const m: Moment = {
    id: `${kind}-${p.ply}`,
    kind,
    ply: p.ply,
    fen: p.fen,
    from: p.from,
    to: p.to,
    san: p.san,
    color: p.color,
    headline,
    detail,
    score,
  };
  if (p.mate) {
    const sq = kingSquare(p.fen, p.color === 'w' ? 'b' : 'w');
    if (sq) {
      m.alertSquare = sq;
      m.alert = 'mate';
    }
  } else if (p.check) {
    const sq = kingSquare(p.fen, p.color === 'w' ? 'b' : 'w');
    if (sq) {
      m.alertSquare = sq;
      m.alert = 'check';
    }
  }
  return m;
}

/**
 * Material the mover gained (positive) or lost (negative) from just before ply index i to `after` plies after it.
 * `fromExchange`: when the previous move was a capture too, count from before THAT move, so a recapture ("Qxd8+ Kxd8")
 * is seen as the trade it is and not as a free win.
 */
function netGain(plies: Ply[], i: number, base: number, after = 1, fromExchange = false): number {
  const startIdx = fromExchange && i > 0 && plies[i - 1].captured ? i - 2 : i - 1;
  const before = startIdx >= 0 ? plies[startIdx].material : base;
  const end = plies[Math.min(i + after, plies.length - 1)].material;
  const sign = plies[i].color === 'w' ? 1 : -1;
  return sign * (end - before);
}

/** Did the OTHER side checkmate within `horizon` plies after ply index i? (then the "win" was really a sacrifice by them) */
function opponentMatesSoon(plies: Ply[], i: number, horizon: number): boolean {
  const mover = plies[i].color;
  for (let j = i + 1; j <= Math.min(plies.length - 1, i + horizon); j++) {
    if (plies[j].color !== mover && plies[j].mate) return true;
  }
  return false;
}

/** Did the mover checkmate within `horizon` plies after ply index i? (the mover's own later moves only) */
function matesSoon(plies: Ply[], i: number, horizon: number): boolean {
  const mover = plies[i].color;
  for (let j = i + 1; j <= Math.min(plies.length - 1, i + horizon); j++) {
    if (plies[j].color === mover && plies[j].mate) return true;
  }
  return false;
}

export type DetectOptions = {
  /** Largest number of moments returned. */
  max?: number;
};

/** Everything that needs only the moves. Best first. A game with at least one move always returns at least one moment. */
export function detectMoments(pgn: string | null | undefined, opts: DetectOptions = {}): Moment[] {
  const { plies, startMaterial } = replayAll(pgn);
  if (plies.length === 0) return [];
  const found: Moment[] = [];

  plies.forEach((p, i) => {
    // Checkmate (the last move of the game).
    if (p.mate) {
      found.push(moment('checkmate', p, 'CHECKMATE!', detailFor(p), SCORE.checkmate));
    }

    // A sacrifice that ends in mate: the mover gives up material and still mates within 4 plies.
    const gain = netGain(plies, i, startMaterial); // right after the opponent's reply
    if (!p.mate && gain <= -3 && matesSoon(plies, i, 4)) {
      const queen = gain <= -8;
      found.push(
        moment(
          'sacrifice',
          p,
          queen ? 'QUEEN SACRIFICE!' : 'BRILLIANT SACRIFICE!',
          detailFor(p, 'leads to mate'),
          SCORE.sacrifice + (queen ? 4 : 0)
        )
      );
    }

    // Winning a queen / a rook: the material must still be up a move later, so trades and recaptures do not count, and it
    // must not be a sacrifice by the other side that ends in their checkmate.
    const solid = Math.min(netGain(plies, i, startMaterial, 1, true), netGain(plies, i, startMaterial, 3, true));
    if (!opponentMatesSoon(plies, i, 4)) {
      if (p.captured === 'q' && solid >= 6) {
        found.push(moment('queen_win', p, 'WINS THE QUEEN!', detailFor(p), SCORE.queen_win + Math.min(8, solid - 6)));
      } else if (p.captured === 'r' && solid >= 4) {
        found.push(moment('rook_win', p, 'WINS A ROOK!', detailFor(p), SCORE.rook_win + Math.min(6, solid - 4)));
      }
    }

    // Promotion.
    if (p.promotion && !p.mate) {
      const queen = p.promotion === 'q';
      found.push(
        moment(
          'promotion',
          p,
          queen ? 'PROMOTES TO A QUEEN!' : 'UNDERPROMOTION!',
          detailFor(p),
          SCORE.promotion + (queen ? 0 : 6) + (p.check ? 4 : 0)
        )
      );
    }
  });

  const last = plies[plies.length - 1];
  if (!last.mate) {
    try {
      if (new Chess(last.fen).isStalemate()) {
        found.push(moment('stalemate', last, 'STALEMATE!', detailFor(last), SCORE.stalemate));
      }
    } catch {
      /* ignore */
    }
  }
  // Always give the player something to share, even after a short game that ended by resignation or the clock.
  found.push(moment('final', last, 'FINAL POSITION', `After ${fullMove(last.ply)} ${fullMove(last.ply) === 1 ? 'move' : 'moves'} · ${last.san}`, SCORE.final));

  return rank(dedupe(found), opts.max);
}

/** A card for one specific position (the replay screen's "this position"). */
export function positionMoment(pgn: string | null | undefined, ply: number): Moment | null {
  const plies = replay(pgn);
  const p = plies[ply - 1];
  if (!p) return null;
  return moment('position', p, `MOVE ${fullMove(p.ply)}`, `${p.color === 'w' ? 'White' : 'Black'} plays ${p.san}`, SCORE.position);
}

function dedupe(list: Moment[]): Moment[] {
  const seen = new Set<string>();
  const out: Moment[] = [];
  // Highest-scoring first so, for one ply, the better description wins (e.g. a mating promotion stays "checkmate").
  for (const m of [...list].sort((a, b) => b.score - a.score)) {
    const key = String(m.ply);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(m);
  }
  return out;
}

function rank(list: Moment[], max?: number): Moment[] {
  const sorted = [...list].sort((a, b) => b.score - a.score || b.ply - a.ply);
  return max ? sorted.slice(0, max) : sorted;
}

/** Merge extra moments (e.g. the engine's swings) into a list: one card per move (the higher-ranked one), ranked. */
export function mergeMoments(base: Moment[], extra: Moment[], max?: number): Moment[] {
  return rank(dedupe([...base, ...extra]), max);
}

/** Whose moment is it? The player who did it (for a swing: the one it helped). */
export function ownerOf(m: Moment): Color {
  return m.favors ?? m.color;
}

/** Re-ranks for one viewer: their own highlights first, what the opponent did to them last (still available as a card). */
export function prioritizeFor(moments: Moment[], me: Color, max?: number): Moment[] {
  const adjusted = moments.map((m) =>
    m.kind === 'final' || m.kind === 'position' || ownerOf(m) === me ? m : { ...m, score: m.score - 45 }
  );
  return rank(adjusted, max);
}

// ---------------------------------------------------------------------------------------------
// Evaluation swings (engine)
// ---------------------------------------------------------------------------------------------

/** Score of the best move for the side to move in `fen`, in centipawns (mate scores allowed), or null if unavailable. */
export type Analyse = (fen: string) => Promise<number | null>;

/** Centipawns clamped like the coach does: ordinary scores within ±1500, mates mapped to ±(3000 - moves). */
export function clampScore(score: number): number {
  const MATE = 100000;
  if (score >= MATE - 200) return 3000 - Math.floor((MATE - score + 1) / 2);
  if (score <= -MATE + 200) return -3000 + Math.floor((MATE + score + 1) / 2);
  return Math.max(-1500, Math.min(1500, score));
}

export type SwingOptions = {
  /** Skip the opening: no swings before this ply. Default 8. */
  minPly?: number;
  /** Smallest swing (centipawns) worth a card. Default 300. */
  threshold?: number;
  /** Stop analysing after this long. Default 3000 ms. */
  budgetMs?: number;
  /** At most this many swing cards. Default 2. */
  maxSwings?: number;
  now?: () => number;
  shouldAbort?: () => boolean;
};

/** White-perspective evaluation after each ply (index 0 = start position). null = not analysed. */
export type Evals = Array<number | null>;

/** Pure part: picks the swings from a list of white-perspective evaluations. */
export function swingMoments(plies: Ply[], evals: Evals, opts: SwingOptions = {}): Moment[] {
  const threshold = opts.threshold ?? 300;
  const minPly = opts.minPly ?? 8;
  const cands: Array<{ ply: Ply; d: number; before: number; after: number }> = [];
  for (let k = Math.max(1, minPly); k < evals.length; k++) {
    const a = evals[k - 1];
    const b = evals[k];
    if (a === null || b === null) continue;
    const d = b - a;
    if (Math.abs(d) < threshold) continue;
    // Already decided either way before and after: the swing is not interesting.
    if ((a >= 900 && b >= 900) || (a <= -900 && b <= -900)) continue;
    // It must hold up one move later (guards against search-horizon noise), when we have that evaluation.
    const c = evals[k + 1];
    if (c !== null && c !== undefined && Math.abs(c - a) < threshold * 0.7) continue;
    // ... and the evaluation just before it must have been steady (otherwise "before" was the blip and this is it undone).
    const z = evals[k - 2];
    if (z !== null && z !== undefined && Math.abs(z - a) >= threshold * 0.7) continue;
    cands.push({ ply: plies[k - 1], d, before: a, after: b });
  }
  cands.sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  const chosen: typeof cands = [];
  for (const c of cands) {
    if (chosen.length >= (opts.maxSwings ?? 2)) break;
    if (chosen.some((o) => Math.abs(o.ply.ply - c.ply.ply) < 4)) continue;
    chosen.push(c);
  }
  return chosen.map((c) => {
    const side = c.d > 0 ? 'White' : 'Black';
    const flipped = (c.before <= -100 && c.after >= 100) || (c.before >= 100 && c.after <= -100);
    const mateSwing = Math.abs(c.after) >= 2500;
    const pawns = (Math.abs(c.d) / 100).toFixed(1);
    const headline = mateSwing ? 'MATE IS COMING!' : flipped ? 'TURNING POINT!' : 'BIG SWING!';
    const extra = mateSwing ? `forced mate for ${side}` : `${pawns} pawns for ${side}`;
    const score = 58 + Math.min(30, Math.abs(c.d) / 100) + (mateSwing ? 6 : 0) + (flipped ? 4 : 0);
    const m = moment('swing', c.ply, headline, detailFor(c.ply, extra), score);
    m.favors = c.d > 0 ? 'w' : 'b';
    return m;
  });
}

/**
 * Asks the engine for the evaluation after each ply (with a time budget) and returns the biggest swings.
 * `analyse` is injected so the app can use its cooperative engine and the tests can use the synchronous one.
 */
export async function findSwings(pgn: string | null | undefined, analyse: Analyse, opts: SwingOptions = {}): Promise<Moment[]> {
  const { plies, start } = replayAll(pgn);
  const minPly = Math.max(1, opts.minPly ?? 8);
  if (plies.length < minPly) return [];
  const now = opts.now ?? Date.now;
  const started = now();
  const budget = opts.budgetMs ?? 3000;

  const evals: Evals = new Array(plies.length + 1).fill(null);
  for (let k = minPly - 1; k <= plies.length; k++) {
    if (opts.shouldAbort?.()) return [];
    if (now() - started > budget) break;
    const fen = k === 0 ? start : plies[k - 1].fen;
    const turn: Color = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    let score: number | null = null;
    try {
      const chess = new Chess(fen);
      if (chess.isCheckmate()) score = -3000;
      else if (chess.isDraw() || chess.isStalemate()) score = 0;
      else {
        const s = await analyse(fen);
        score = s === null ? null : clampScore(s);
      }
    } catch {
      score = null;
    }
    if (score !== null) evals[k] = turn === 'w' ? score : -score;
  }
  if (opts.shouldAbort?.()) return [];
  return swingMoments(plies, evals, { ...opts, minPly });
}
