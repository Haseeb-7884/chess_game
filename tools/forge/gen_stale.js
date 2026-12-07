// Generates stalemate puzzles by random search + exhaustive verification.
// node gen_stale.js <seconds> > data/stale.json
const { Chess } = require('chess.js');
const E = require('./lib/engine.js');
const secs = +process.argv[2] || 60;
let seed = +process.env.SEED || 424242;
const rng = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const FILE = 'abcdefgh';
const sqs = []; for (let r = 1; r <= 8; r++) for (const f of FILE) sqs.push(f + r);
const pick = (a) => a[Math.floor(rng() * a.length)];
const dist = (a, b) => Math.max(Math.abs(FILE.indexOf(a[0]) - FILE.indexOf(b[0])), Math.abs(+a[1] - +b[1]));
const edgeSq = sqs.filter(s => s[0] === 'a' || s[0] === 'h' || s[1] === '1' || s[1] === '8');
const cornerish = sqs.filter(s => (s[0] === 'a' || s[0] === 'h') && (s[1] === '1' || s[1] === '8'));

function build(spec, turn) {
  const g = new Chess(); g.clear();
  const used = new Set();
  for (const [type, color, sq] of spec) { if (used.has(sq)) return null; used.add(sq); if ((type === 'p') && (sq[1] === '1' || sq[1] === '8')) return null; g.put({ type, color }, sq); }
  const fen = g.fen().replace(/ [wb] /, ` ${turn} `);
  try { const x = new Chess(fen); return x; } catch { return null; }
}
const otherInCheck = (fen) => { const parts = fen.split(' '); parts[1] = parts[1] === 'w' ? 'b' : 'w'; try { return new Chess(parts.join(' ')).isCheck(); } catch { return true; } };
const key = fen => fen.split(' ').slice(0, 4).join(' ');
const uciOf = m => m.from + m.to + (m.promotion || '');

const stats = { exh: 0, tried: 0 };
const out = []; const seen = new Set();
const deadline = Date.now() + secs * 1000;

function trySave() {
  // A (side to move) is losing; B has K + Q/R (+ extra). Look for a forced stalemate in one.
  const a = rng() < 0.5 ? 'w' : 'b', b = a === 'w' ? 'b' : 'w';
  const ak = pick(rng() < 0.7 ? cornerish : edgeSq);
  const bk = pick(sqs.filter(s => dist(s, ak) >= 2 && dist(s, ak) <= 3));
  const spec = [['k', a, ak], ['k', b, bk]];
  const bigB = pick(['q', 'r', 'r', 'q']);
  spec.push([bigB, b, pick(sqs)]);
  if (rng() < 0.35) spec.push([pick(['r', 'q', 'p']), b, pick(sqs)]);
  const aExtra = pick(['r', 'b', 'n', 'p', 'q', 'r']);
  spec.push([aExtra, a, pick(sqs)]);
  if (rng() < 0.3) spec.push(['p', a, pick(sqs)]);
  const g = build(spec, a); if (!g) return;
  const fen = g.fen(); if (otherInCheck(fen) || g.isGameOver() || g.isCheck()) return;
  const k = key(fen); if (seen.has(k)) return; seen.add(k);
  const moves = g.moves({ verbose: true });
  if (moves.length < 4 || moves.length > 24) return;
  const sol = [];
  for (const m of moves) {
    const g1 = new Chess(fen); g1.move(m);
    if (g1.isGameOver()) continue;
    const reps = g1.moves({ verbose: true }); if (!reps.length) continue;
    let all = true;
    for (const r of reps) { const g2 = new Chess(g1.fen()); g2.move(r); if (!g2.isStalemate()) { all = false; break; } }
    if (all) sol.push(m);
  }
  stats.exh += sol.length ? 1 : 0;
  if (!sol.length || sol.length > 2) return;
  // must be a genuine escape: engine says the other moves lose
  const sc = E.analyseMoves({ fen }, { maxDepth: 4, timeMs: 600 });
  const sols = new Set(sol.map(m => m.from + m.to + (m.promotion || '')));
  const others = sc.filter(s => !sols.has(uciOf(s.move)));
  if (!others.length || others[0].score > -250) return;
  const s0 = sc.find(s => sols.has(uciOf(s.move))); if (!s0 || Math.abs(s0.score) > 60) return;
  const reps = new Chess(fen); reps.move(sol[0]);
  const rep = reps.moves({ verbose: true })[0]; reps.move(rep);
  out.push({ kind: 'save', fen, line: [sol[0].san, rep.san], solutions: sol.map(m => m.san), pieces: spec.length });
}
function tryAvoid(n) {
  const w = rng() < 0.5 ? 'w' : 'b', l = w === 'w' ? 'b' : 'w';
  const lk = pick(rng() < 0.8 ? cornerish.concat(edgeSq) : sqs);
  const wk = pick(sqs.filter(s => dist(s, lk) >= 2 && dist(s, lk) <= 3));
  const spec = [['k', w, wk], ['k', l, lk], [pick(['q', 'q', 'r']), w, pick(sqs)]];
  if (rng() < 0.3) spec.push(['p', l, pick(sqs)]);
  const g = build(spec, w); if (!g) return;
  const fen = g.fen(); if (otherInCheck(fen) || g.isGameOver() || g.isCheck()) return;
  const k = key(fen) + 'A'; if (seen.has(k)) return; seen.add(k);
  const moves = g.moves({ verbose: true });
  const mates = [], stales = [];
  for (const m of moves) { const x = new Chess(fen); x.move(m); if (x.isCheckmate()) mates.push(m); else if (x.isStalemate()) stales.push(m); }
  if (n === 1) {
    if (mates.length < 1 || mates.length > 2 || stales.length < 1) return;
    // the tempting stalemate move should be a non-trivial one (not only king moves): any is fine
    const x = new Chess(fen); x.move(mates[0]);
    out.push({ kind: 'avoid', n: 1, fen, line: [mates[0].san], mates: mates.map(m => m.san), stales: stales.map(m => m.san), pieces: spec.length });
  } else {
    if (!stales.length || mates.length) return;
    const sc = E.analyseMoves({ fen }, { maxDepth: 5, timeMs: 700 });
    if (!sc.length) return;
    const mn = E.mateIn(sc[0].score); if (mn !== 2) return;
    const good = sc.filter(s => E.mateIn(s.score) === 2); if (good.length > 2) return;
    // build the line
    const x = new Chess(fen); const mv = x.move({ from: good[0].move.from, to: good[0].move.to, promotion: good[0].move.promotion });
    const d = E.analyseMoves({ fen: x.fen() }, { maxDepth: 4, timeMs: 300 }); if (!d.length) return;
    const dm = x.move({ from: d[0].move.from, to: d[0].move.to, promotion: d[0].move.promotion });
    const f = E.analyseMoves({ fen: x.fen() }, { maxDepth: 3, timeMs: 200 }); if (!f.length) return;
    const fm = x.move({ from: f[0].move.from, to: f[0].move.to, promotion: f[0].move.promotion });
    if (!x.isCheckmate()) return;
    out.push({ kind: 'avoid', n: 2, fen, line: [mv.san, dm.san, fm.san], mates: good.map(s => s.move.from + s.move.to), stales: stales.map(m => m.san), pieces: spec.length });
  }
}
let i = 0;
while (Date.now() < deadline) {
  i++;
  const r = i % 10;
  const M = process.env.MODE;
  if (M === 'save') trySave(); else if (M === 'avoid') { if (r < 7) tryAvoid(1); else tryAvoid(2); } else if (r < 6) trySave(); else if (r < 9) tryAvoid(1); else tryAvoid(2);
}
console.error('exh', stats.exh, 'iterations', i, 'save', out.filter(o => o.kind === 'save').length, 'avoid1', out.filter(o => o.kind === 'avoid' && o.n === 1).length, 'avoid2', out.filter(o => o.kind === 'avoid' && o.n === 2).length);
console.log(JSON.stringify(out, null, 1));
