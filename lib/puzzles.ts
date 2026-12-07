import { Chess, type PieceSymbol } from 'chess.js';
import { mateIn, type EngineMove, type MoveScore } from './engine';
import { judgeMove, moveReasons, PIECE_NAME, sameMove, sanOf, soft, STALEMATE_EXPLAINER } from './coach';
import { PUZZLES } from './puzzleData';

/**
 * Puzzles. The positions in puzzleData.ts were found and verified offline (tools/forge); at run
 * time the same analysis engine that Zeno uses decides whether a move solves the puzzle, so
 * EVERY winning move is accepted (not just the one in the book solution) and the opponent
 * always defends as well as it can.
 */
export type PackId = 'mate1' | 'mate2' | 'mate3' | 'tactics' | 'stalemate-save' | 'stalemate-avoid' | 'endgames';
export type Goal = 'mate' | 'win' | 'stalemate' | 'avoid' | 'drill';

export type Puzzle = {
  id: string;
  pack: PackId;
  title: string;
  fen: string;
  goal: Goal;
  /** Moves the learner must make: "mate in n", the length of a combination, or the move limit of a drill. */
  n: number;
  diff: 1 | 2 | 3;
  theme: string;
  prompt: string;
  /** The model solution in SAN, starting with the learner's first move. */
  line: string[];
  lesson: string;
  hints: [string, string];
};

export type Pack = {
  id: PackId;
  name: string;
  blurb: string;
  icon: 'target' | 'puzzle' | 'flag' | 'crown' | 'bulb' | 'check';
};

export const PACKS: Pack[] = [
  { id: 'mate1', name: 'Checkmate in 1', blurb: 'Find the one move that ends the game. Learn the classic mating patterns.', icon: 'check' },
  { id: 'mate2', name: 'Checkmate in 2', blurb: 'A quiet or forcing first move, then mate. Think about what the king can do.', icon: 'target' },
  { id: 'mate3', name: 'Checkmate in 3', blurb: 'Plan three moves ahead. Every defence has to be answered.', icon: 'crown' },
  { id: 'tactics', name: 'Win material', blurb: 'Forks, pins, skewers, hanging pieces and combinations.', icon: 'bulb' },
  { id: 'stalemate-save', name: 'Save the game: stalemate tricks', blurb: 'You are losing. Find the sacrifice that forces a stalemate draw.', icon: 'flag' },
  { id: 'stalemate-avoid', name: 'Don’t stalemate!', blurb: 'You are winning. One tempting move throws it all away. Find the real win.', icon: 'puzzle' },
  { id: 'endgames', name: 'Checkmate school', blurb: 'Play it out against Zeno: king + queen, king + rook and more, step by step.', icon: 'crown' },
];

export const THEMES: Record<string, { name: string; text: string }> = {
  'back-rank': { name: 'Back-rank mate', text: 'The king is trapped on its own back rank by its own pawns. A rook or queen check along that rank cannot be blocked or escaped.' },
  smothered: { name: 'Smothered mate', text: 'The king is surrounded by its own pieces, so a knight check (which cannot be blocked) is mate.' },
  scholar: { name: 'Queen and bishop mate', text: 'The queen delivers mate on f7/f2 protected by a bishop. Always check which squares your king-side pawn is guarded on.' },
  'queen-king': { name: 'Queen supported by the king', text: 'The queen gives mate next to the king while the king protects her, so she cannot be captured.' },
  'queen-piece': { name: 'Queen mate', text: 'The queen delivers check with a friendly piece protecting her, and the king has no flight squares left.' },
  'rook-mate': { name: 'Rook mate', text: 'The rook checks along a line while the other pieces cover the squares the king could run to.' },
  'two-rooks': { name: 'Two-rook ladder', text: 'Two rooks take turns checking on neighbouring ranks or files and push the king to the edge.' },
  'knight-mate': { name: 'Knight mate', text: 'The knight gives check; no piece can block a knight, so the king needs a flight square. There is none.' },
  'bishop-mate': { name: 'Bishop mate', text: 'The bishop delivers check along a diagonal while the king’s escape squares are covered.' },
  'pawn-mate': { name: 'Pawn mate', text: 'A pawn gives the final check; pawns capture diagonally, so the king has no way out.' },
  fork: { name: 'Fork', text: 'One piece attacks two (or more) targets at once. The opponent can only save one.' },
  pin: { name: 'Pin', text: 'A piece cannot move because a more valuable piece (often the king) stands behind it on the same line.' },
  skewer: { name: 'Skewer', text: 'The valuable piece in front must move away, and you capture the piece behind it.' },
  discovered: { name: 'Discovered attack', text: 'You move one piece and reveal an attack by another piece behind it. Two threats at once.' },
  hanging: { name: 'Free piece', text: 'A piece was left unprotected. Always ask: what is attacked, and what is defended?' },
  combination: { name: 'Combination', text: 'A short sequence of forcing moves: checks, captures and threats, that wins material.' },
  'stalemate-save': { name: 'Stalemate escape', text: 'When you are lost, sacrifice your last pieces so that the opponent has to capture and then you have no legal move: stalemate is a draw.' },
  'stalemate-avoid': { name: 'Avoiding stalemate', text: STALEMATE_EXPLAINER },
  mating: { name: 'Checkmate', text: 'Use every piece: take away the king’s squares, then give check so it cannot escape.' },
};

export const PUZZLE_LIST: Puzzle[] = PUZZLES;
export const PUZZLE_BY_ID: Record<string, Puzzle> = Object.fromEntries(PUZZLE_LIST.map((p) => [p.id, p]));
export const puzzlesIn = (pack: PackId): Puzzle[] => PUZZLE_LIST.filter((p) => p.pack === pack);

// ── Run-time judging (the same code is used by the offline checker) ──────────────────

export type Scorer = (fen: string, opts: { maxDepth: number; timeMs: number }) => Promise<MoveScore[]>;
type MoveLike = { from: string; to: string; promotion?: string };

export const depthFor = (goal: Goal, remaining: number) => (goal === 'mate' || goal === 'avoid' ? Math.max(4, remaining * 2 + 1) : 5);
export const timeFor = (goal: Goal, remaining: number) => (goal === 'mate' || goal === 'avoid' ? 500 + remaining * 500 : 1200);

export type Attempt = {
  ok: boolean;
  /** Short explanation of why the move works or fails (never reveals the answer). */
  why: string;
  /** Set when the move ended the game in stalemate. */
  stalemate: boolean;
  /** Score of the move (for the checker). */
  mate: number | null;
};

async function refutation(fenAfter: string, scorer: Scorer): Promise<string> {
  const g = new Chess(fenAfter);
  if (g.isGameOver()) return '';
  const replies = await scorer(fenAfter, { maxDepth: 3, timeMs: 250 });
  const reply = replies[0];
  if (!reply) return '';
  const san = sanOf(fenAfter, reply.move);
  const why = moveReasons(fenAfter, reply.move, 1)[0];
  return `${san} answers it: it ${why}.`;
}

export async function judgeAttempt(
  p: Pick<Puzzle, 'goal'>,
  fenBefore: string,
  played: MoveLike,
  remaining: number,
  scorer: Scorer
): Promise<Attempt> {
  const scores = await scorer(fenBefore, { maxDepth: depthFor(p.goal, remaining), timeMs: timeFor(p.goal, remaining) });
  const me = scores.find((s) => sameMove(s.move, played));
  const best = scores[0];
  const g = new Chess(fenBefore);
  g.move({ from: played.from, to: played.to, promotion: played.promotion as PieceSymbol | undefined });
  const stalemate = g.isStalemate();
  if (!me || !best) return { ok: false, why: 'That move is not possible here.', stalemate: false, mate: null };
  const mm = mateIn(me.score);
  const fenAfter = g.fen();

  if (p.goal === 'mate' || p.goal === 'avoid') {
    if (mm !== null && mm > 0 && mm <= remaining) return { ok: true, why: '', stalemate: false, mate: mm };
    if (stalemate) return { ok: false, why: `That is stalemate! ${STALEMATE_EXPLAINER}`, stalemate, mate: mm };
    if (mm !== null && mm > remaining) return { ok: false, why: `That still wins, but it is slower than the mate in ${remaining} you can force.`, stalemate, mate: mm };
    if (remaining === 1) return { ok: false, why: 'That is not checkmate. Look for a check where the king has no escape square and nothing can block or capture.', stalemate, mate: mm };
    const ref = await refutation(fenAfter, scorer);
    return { ok: false, why: `That does not force mate in ${remaining}. ${ref}`.trim(), stalemate, mate: mm };
  }
  if (p.goal === 'stalemate') {
    if (stalemate) return { ok: true, why: '', stalemate, mate: null };
    // A move that keeps the draw alive (the opponent cannot avoid the stalemate) is correct too.
    if (soft(me.score) >= soft(best.score) - 60 && Math.abs(soft(me.score)) < 200) return { ok: true, why: '', stalemate, mate: null };
    const ref = await refutation(fenAfter, scorer);
    return { ok: false, why: `That does not save the game. ${ref}`.trim(), stalemate, mate: mm };
  }
  if (p.goal === 'drill') {
    if (stalemate) return { ok: false, why: `That is stalemate, a draw instead of a win. ${STALEMATE_EXPLAINER}`, stalemate, mate: mm };
    const j = judgeMove(scores, played);
    if (j && (j.verdict === 'mistake' || j.verdict === 'blunder')) {
      const ref = await refutation(fenAfter, scorer);
      return { ok: false, why: `That lets the win slip. ${ref}`.trim(), stalemate, mate: mm };
    }
    return { ok: true, why: '', stalemate, mate: mm };
  }
  // 'win': any move that is (nearly) as good as the best one.
  const j = judgeMove(scores, played);
  if (j && (j.verdict === 'best' || j.verdict === 'good')) return { ok: true, why: '', stalemate, mate: mm };
  const ref = await refutation(fenAfter, scorer);
  return {
    ok: false,
    why: j && j.verdict === 'inaccuracy' ? `Playable, but there is a stronger move. ${ref}`.trim() : `That does not win material. ${ref}`.trim(),
    stalemate,
    mate: mm,
  };
}

/** The opponent's reply: the best defence the analysis can find (it delays mate as long as possible). */
export async function pickDefence(fenAfter: string, scorer: Scorer): Promise<EngineMove | null> {
  const g = new Chess(fenAfter);
  if (g.isGameOver()) return null;
  const scores = await scorer(fenAfter, { maxDepth: 5, timeMs: 500 });
  return scores[0]?.move ?? null;
}

/** The first move of the best solution, for hints (computed by the same analysis). */
export async function bestMove(p: Pick<Puzzle, 'goal'>, fen: string, remaining: number, scorer: Scorer): Promise<EngineMove | null> {
  const scores = await scorer(fen, { maxDepth: depthFor(p.goal, remaining), timeMs: timeFor(p.goal, remaining) });
  return scores[0]?.move ?? null;
}

export const PIECE_WORD = PIECE_NAME;
