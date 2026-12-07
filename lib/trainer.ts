import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type { Course, Variation } from './repertoire';
import { moveReasons, PIECE_NAME, sanOf } from './coach';

/**
 * The opening trainer's brain (pure logic, no React). A course is a tree of moves: at the
 * learner's turn the book move(s) are accepted; at Zeno's turn it picks one of the known replies
 * (at random, or the one the learner asked to study). Every reply Zeno could have chosen is
 * reported so the learner sees how many ways the opening can go.
 */
const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

export type Child = { san: string; vars: string[] };

export type Session = {
  course: Course;
  game: Chess;
  /** Variations still consistent with the moves played so far. */
  active: string[];
  /** If set, Zeno only plays this variation (the learner chose to study it). */
  focus: string | null;
  misses: number;
};

export function newSession(course: Course, focus: string | null = null): Session {
  return { course, game: new Chess(), active: focus ? [focus] : course.variations.map((v) => v.id), focus, misses: 0 };
}

const byId = (course: Course, id: string): Variation => course.variations.find((v) => v.id === id)!;

/** The next moves available from here, each with the variations that continue that way. */
export function children(s: Session): Child[] {
  const ply = s.game.history().length;
  const map = new Map<string, string[]>();
  for (const id of s.active) {
    const v = byId(s.course, id);
    if (ply < v.moves.length) {
      // Same SAN can be reached by different variations only if they share the line so far.
      const list = map.get(v.moves[ply]) ?? [];
      list.push(id);
      map.set(v.moves[ply], list);
    }
  }
  return [...map.entries()].map(([san, vars]) => ({ san, vars }));
}

export const isLearnersTurn = (s: Session) => s.game.turn() === s.course.side;
export const isFinished = (s: Session) => children(s).length === 0;

/** Zeno chooses its reply. Lines the learner has not completed yet are three times as likely. */
export function zenoPick(s: Session, done: Set<string>, rng: () => number = Math.random): Child | null {
  const options = children(s);
  if (options.length === 0) return null;
  const weights = options.map((o) => 1 + 2 * o.vars.filter((id) => !done.has(id)).length);
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < options.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return options[i];
  }
  return options[options.length - 1];
}

export type Applied = {
  san: string;
  /** A hand-written note from the course, or a plain-English description. */
  note: string;
  fenBefore: string;
  from: string;
  to: string;
  /** Other moves that were possible here (only meaningful at Zeno's turn). */
  alternatives: { san: string; label: string }[];
  /** Set when exactly one variation remains: its name. */
  lineName: string | null;
};

/** Plays a book move into the session (assumes it is one of `children`). */
export function applyMove(s: Session, san: string): Applied {
  const options = children(s);
  const chosen = options.find((o) => o.san === san);
  const fenBefore = s.game.fen();
  const ply = s.game.history().length;
  const any = chosen ? byId(s.course, chosen.vars[0]) : null;
  const m = s.game.move(san);
  const handNote = chosen ? chosen.vars.map((id) => byId(s.course, id).notes[ply]).find(Boolean) : undefined;
  const reasons = moveReasons(fenBefore, { from: m.from, to: m.to, promotion: m.promotion });
  const note = handNote ?? `It ${reasons.join(' and ')}.`;
  const alternatives = options
    .filter((o) => o.san !== san)
    .map((o) => ({ san: o.san, label: byId(s.course, o.vars[0]).name }));
  if (chosen) s.active = chosen.vars;
  s.misses = 0;
  void any;
  return {
    san: m.san,
    note,
    fenBefore,
    from: m.from,
    to: m.to,
    alternatives,
    lineName: s.active.length === 1 ? byId(s.course, s.active[0]).name : null,
  };
}

export type Attempt =
  | { ok: true; applied: Applied }
  | { ok: false; hint: string; reveal: boolean; book: string[] };

/** The learner tries a move. Wrong moves get a hint, then the answer, never a lecture. */
export function tryMove(s: Session, san: string): Attempt {
  const options = children(s);
  const hit = options.find((o) => o.san.replace(/[+#]/g, '') === san.replace(/[+#]/g, ''));
  if (hit) return { ok: true, applied: applyMove(s, hit.san) };
  s.misses += 1;
  const fen = s.game.fen();
  const book = options.map((o) => o.san);
  const first = options[0];
  let hint = 'That is not the book move here.';
  try {
    const probe = new Chess(fen).move(first.san);
    const piece = PIECE_NAME[probe.piece as PieceSymbol];
    hint =
      s.misses === 1
        ? `Not the book move here. Hint: move your ${piece}.`
        : `The book move is ${book.length > 1 ? book.join(' or ') : first.san}${
            book.length === 1 ? ` (${probe.from} → ${probe.to})` : ''
          }.`;
  } catch {
    // keep the default
  }
  return { ok: false, hint, reveal: s.misses >= 2, book };
}

/** Which variation finished (the one whose last move was just played). */
export function finishedVariation(s: Session): Variation | null {
  if (!isFinished(s)) return null;
  const ply = s.game.history().length;
  const done = s.active.map((id) => byId(s.course, id)).find((v) => v.moves.length === ply);
  return done ?? byId(s.course, s.active[0]);
}

export { sanOf };
export type { Square };

/** A hint for the learner's turn: first the piece to look at, then the move itself. */
export function hintFor(s: Session, level: 1 | 2): { text: string; squares: string[] } | null {
  const first = children(s)[0];
  if (!first) return null;
  try {
    const m = new Chess(s.game.fen()).move(first.san);
    if (level === 1) return { text: `Look at your ${PIECE_NAME[m.piece as PieceSymbol]} on ${m.from}.`, squares: [m.from] };
    const more = children(s).length > 1 ? ` (${children(s).map((c) => c.san).join(', ')} are all book moves)` : '';
    return { text: `The book move is ${m.san}${more}.`, squares: [m.from, m.to] };
  } catch {
    return null;
  }
}
