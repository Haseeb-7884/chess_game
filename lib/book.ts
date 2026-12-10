import type { Chess } from 'chess.js';
import { BOOK_NAMES, BOOK_ROWS } from './bookData';
import type { EngineLevel } from './engine';

/**
 * Zeno's opening book. It is built from every line the app teaches (the opening library and all
 * trainer courses), so Zeno plays real theory and, because it chooses between the known moves at
 * random (and avoids repeating its recent choices), a different opening appears game after game.
 *
 * The table itself (lib/bookData.ts) is generated ahead of time by tools/forge/gen_book.js. It used to be built on the
 * phone when the first game started, by replaying every line through chess.js, which froze the screen for about a second.
 */
const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

type Entry = { san: string; weight: number; name: string };
let book: Map<string, Map<string, Entry>> | null = null;

function ensure(): Map<string, Map<string, Entry>> {
  if (book) return book;
  const map = new Map<string, Map<string, Entry>>();
  for (const [k, moves] of BOOK_ROWS) {
    const at = new Map<string, Entry>();
    for (const [san, weight, nameIndex] of moves) at.set(san, { san, weight, name: BOOK_NAMES[nameIndex] });
    map.set(k, at);
  }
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
