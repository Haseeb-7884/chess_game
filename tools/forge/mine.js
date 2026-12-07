// Self-play miner: plays engine-vs-engine games and records positions where the side to move has a
// clear tactical / mating opportunity. Usage: node mine.js <seed> <minutes> <outfile>
const fs = require('fs');
const { Chess } = require('chess.js');
const E = require('./lib/engine.js');
const B = require('./lib/book.js');
const seed0 = +process.argv[2] || 1, minutes = +process.argv[3] || 5, out = process.argv[4] || `data/cand_${seed0}.jsonl`;
let seed = seed0 * 7919 + 13;
const rng = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const deadline = Date.now() + minutes * 60000;
const fd = fs.openSync(out, 'a');
const seen = new Set();
let games = 0, scanned = 0, found = 0;
const LV = ['beginner', 'easy', 'easy', 'medium'];
while (Date.now() < deadline) {
  const g = new Chess();
  const lw = LV[Math.floor(rng() * LV.length)], lb = LV[Math.floor(rng() * LV.length)];
  // random opening from the book for 4-10 plies
  const bookPlies = 4 + Math.floor(rng() * 7);
  for (let i = 0; i < bookPlies; i++) { const m = B.pickBookMove(g, 'hard', rng); if (!m) break; g.move(m.san); }
  let ply = g.history().length;
  while (!g.isGameOver() && ply < 110) {
    const fen = g.fen();
    if (ply >= 12) {
      const key = fen.split(' ').slice(0, 4).join(' ');
      if (!seen.has(key)) {
        seen.add(key); scanned++;
        // layer 1: cheap
        const s1 = E.analyseMoves({ fen }, { maxDepth: 3, timeMs: 40 });
        if (s1.length > 1 && (s1[0].score >= 250 || E.mateIn(s1[0].score) !== null) && s1[0].score - s1[1].score >= 120) {
          const s2 = E.analyseMoves({ fen }, { maxDepth: 6, timeMs: 400 });
          if (s2.length > 1) {
            const rec = { fen, ply, top: s2.slice(0, 4).map(x => [x.move.from + x.move.to + (x.move.promotion || ''), x.score]), n: s2.length };
            fs.writeSync(fd, JSON.stringify(rec) + '\n'); found++;
          }
        }
      }
    }
    const lvl = g.turn() === 'w' ? lw : lb;
    const m = E.chooseMove({ fen }, lvl, rng);
    if (!m) break;
    try { g.move(m); } catch { break; }
    ply++;
  }
  games++;
  if (games % 20 === 0) console.error(`[${seed0}] games ${games} scanned ${scanned} found ${found}`);
}
console.error(`[${seed0}] DONE games ${games} scanned ${scanned} found ${found}`);
