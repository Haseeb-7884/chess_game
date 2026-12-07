import { Chess } from 'chess.js';
import { OPENINGS } from './openings';
import { COURSES } from './repertoire';
import type { EngineLevel } from './engine';

/**
 * Zeno's opening book. It is built from every line the app teaches (the opening library and all
 * trainer courses), so Zeno plays real theory and, because it chooses between the known moves at
 * random (and avoids repeating its recent choices), a different opening appears game after game.
 */
const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

type Entry = { san: string; weight: number; name: string };
let book: Map<string, Map<string, Entry>> | null = null;

// A few extra lines so Zeno also opens with 1.Nf3 and meets odd first moves.
const EXTRA: { name: string; moves: string }[] = [
  { name: 'Réti Opening', moves: 'Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3 O-O Nbd2 c5 e4 Nc6 Re1' },
  { name: 'King’s Indian Attack', moves: 'Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3 d6 e4 e5 Nbd2 Nc6 c3 a5' },
  { name: 'Réti vs …c5', moves: 'Nf3 c5 c4 Nf6 Nc3 e6 g3 b6 Bg2 Bb7 O-O Be7' },
  { name: 'Bird’s Opening', moves: 'f4 d5 Nf3 Nf6 e3 g6 Be2 Bg7 O-O O-O d3 c5' },
  { name: 'Pirc Defence', moves: 'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O c6 a4 Nbd7' },
  { name: 'Modern Defence', moves: 'e4 g6 d4 Bg7 Nc3 d6 Nf3 a6 Be2 b5 O-O Nd7' },
  { name: 'Dutch Defence', moves: 'd4 f5 g3 Nf6 Bg2 e6 Nf3 Be7 O-O O-O c4 d6 Nc3 Qe8' },
  { name: 'Nimzo-Indian Defence', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O Nc6 a3 Bxc3 bxc3 dxc4 Bxc4 Qc7' },
  { name: 'Queen’s Indian Defence', moves: 'd4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Be7 O-O O-O Nc3 Ne4 Qc2 Nxc3 Qxc3 c5' },
  { name: 'Grünfeld Defence', moves: 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Nf3 c5 Be3 Qa5 Qd2 O-O' },
  { name: 'Trompowsky Attack', moves: 'd4 Nf6 Bg5 Ne4 Bf4 d5 e3 c5 c3 Nc6 Nd2 Nxd2 Qxd2 e6' },
  { name: 'Vienna Game', moves: 'e4 e5 Nc3 Nf6 Bc4 Nxe4 Qh5 Nd6 Bb3 Be7 Nf3 Nc6 Nxe5 O-O' },
  { name: 'Philidor Defence', moves: 'e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7 Bc4 Be7 O-O O-O Re1 c6 a4 exd4 Nxd4' },
  { name: 'Four Knights Game', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O d3 Bxc3 bxc3 d6 Bg5 Qe7 Re1 Nd8 d4 Ne6' },
];

function ensure(): Map<string, Map<string, Entry>> {
  if (book) return book;
  const map = new Map<string, Map<string, Entry>>();
  const add = (moves: string[], name: string, w = 1) => {
    const g = new Chess();
    for (const san of moves) {
      const k = key(g.fen());
      const fen = g.fen();
      let m;
      try {
        m = g.move(san);
      } catch {
        return;
      }
      void fen;
      let at = map.get(k);
      if (!at) map.set(k, (at = new Map()));
      const e = at.get(m.san);
      if (e) e.weight += w;
      else at.set(m.san, { san: m.san, weight: w, name });
    }
  };
  for (const l of OPENINGS) if (l.kind === 'opening') add(l.moves, l.name);
  for (const c of COURSES) for (const v of c.variations) add(v.moves, c.name, v.trap ? 0.3 : 1);
  for (const x of EXTRA) add(x.moves.split(' '), x.name);
  book = map;
  return map;
}

/** All book moves known in this position (with how popular they are), or []. */
export function bookMoves(game: Chess): Entry[] {
  const at = ensure().get(key(game.fen()));
  return at ? [...at.values()] : [];
}

/** Whether this position is in the book at all (used to explain "book move" to the learner). */
export function openingNameFor(game: Chess, san: string): string | null {
  return ensure().get(key(game.fen()))?.get(san)?.name ?? null;
}

/** How many plies of theory each level follows (Beginner leaves the book early). */
export const BOOK_DEPTH: Record<EngineLevel, number> = { beginner: 4, easy: 6, medium: 10, hard: 16 };

const recent: string[] = [];
const REMEMBER = 14;

/**
 * Picks a book move at random, favouring popular moves but avoiding the ones Zeno chose recently
 * in the same position, so consecutive games go down different roads.
 */
export function pickBookMove(game: Chess, level: EngineLevel, rng: () => number = Math.random): { san: string; name: string } | null {
  const ply = game.history().length;
  if (ply >= BOOK_DEPTH[level]) return null;
  // Lower levels sometimes just play "their own" move instead of the book.
  if (level === 'beginner' && rng() < 0.3) return null;
  const options = bookMoves(game);
  if (options.length === 0) return null;
  const k = key(game.fen());
  const weights = options.map((o) => {
    const seen = recent.filter((r) => r === `${k}|${o.san}`).length;
    return o.weight / (1 + 2.5 * seen);
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  let chosen = options[options.length - 1];
  for (let i = 0; i < options.length; i++) {
    roll -= weights[i];
    if (roll <= 0) {
      chosen = options[i];
      break;
    }
  }
  recent.push(`${k}|${chosen.san}`);
  if (recent.length > REMEMBER) recent.shift();
  return { san: chosen.san, name: chosen.name };
}
