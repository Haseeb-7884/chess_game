// Stalemate-escape puzzles by backward construction: start from a stalemate, un-play the forced capture
// and the sacrifice, then verify EXHAUSTIVELY that the sacrifice forces stalemate (every reply stalemates).
// node gen_save.js <seconds> > data/save.json
const { Chess } = require('chess.js');
const E = require('./lib/engine.js');
const secs = +process.argv[2] || 60;
let seed = +process.env.SEED || 987654;
const rng = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const FILE = 'abcdefgh'; const sqs = []; for (let r = 1; r <= 8; r++) for (const f of FILE) sqs.push(f + r);
const pick = a => a[Math.floor(rng() * a.length)];
const dist = (a, b) => Math.max(Math.abs(FILE.indexOf(a[0]) - FILE.indexOf(b[0])), Math.abs(+a[1] - +b[1]));
const corner = sqs.filter(s => (s[0] === 'a' || s[0] === 'h') && (s[1] === '1' || s[1] === '8'));
const edge = sqs.filter(s => s[0] === 'a' || s[0] === 'h' || s[1] === '1' || s[1] === '8');
function build(spec, turn) {
  const g = new Chess(); g.clear(); const used = new Set();
  for (const [type, color, sq] of spec) { if (used.has(sq)) return null; used.add(sq); if (type === 'p' && (sq[1] === '1' || sq[1] === '8')) return null; g.put({ type, color }, sq); }
  try { return new Chess(g.fen().replace(/ [wb] /, ` ${turn} `)); } catch { return null; }
}
const flipInCheck = fen => { const p = fen.split(' '); p[1] = p[1] === 'w' ? 'b' : 'w'; try { return new Chess(p.join(' ')).isCheck(); } catch { return true; } };
const key = fen => fen.split(' ').slice(0, 4).join(' ');
const out = []; const seen = new Set(); const deadline = Date.now() + secs * 1000; let tested = 0, stal = 0;

function forcedStalemate(fen, m) {
  const g1 = new Chess(fen); let mv; try { mv = g1.move(m); } catch { return null; }
  if (g1.isGameOver()) return null;
  const reps = g1.moves({ verbose: true }); if (!reps.length) return null;
  for (const r of reps) { const g2 = new Chess(g1.fen()); g2.move(r); if (!g2.isStalemate()) return null; }
  return mv;
}
const AKS = ['h8', 'h1'];
const aPawnSets = [[], ['g7'], ['h7'], ['g7', 'h7'], ['h6'], ['g6'], ['h5'], ['g7', 'h6'], ['h7', 'g6'], ['g2'], ['h2'], ['g2', 'h2'], ['h3'], ['g3'], ['h2', 'g3']];
const bPawnPool = ['g6', 'h6', 'g5', 'h5', 'f6', 'g7', 'h7', 'f7', 'g3', 'h3', 'g4', 'h4', 'f3', 'g2', 'h2', 'f2'];
const sPool = [];
for (const ak of AKS) for (const ap of aPawnSets) {
  if (ap.some(p => (ak === 'h8') !== (+p[1] >= 5))) continue;
  for (const bk of sqs) if (dist(bk, ak) >= 2 && dist(bk, ak) <= 3) for (const heavy of ['q', 'r', 'b', 'n']) for (const hs of sqs) {
    for (const bps of [[], ...bPawnPool.map(x => [x])]) {
      const all = [ak, bk, hs, ...ap, ...bps]; if (new Set(all).size !== all.length) continue;
      sPool.push([ak, ap, bk, heavy, hs, bps]);
    }
  }
}
for (let i = sPool.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [sPool[i], sPool[j]] = [sPool[j], sPool[i]]; }
console.error('S pool', sPool.length);
let si = 0;
while (Date.now() < deadline && si < sPool.length) {
  const [ak, ap, bk, heavy, hs, bps] = sPool[si++];
  const a = ak === 'h8' ? 'b' : 'w', b = a === 'w' ? 'b' : 'w';
  const spec = [['k', a, ak], ['k', b, bk], [heavy, b, hs]];
  for (const p of ap) spec.push(['p', a, p]);
  for (const p of bps) spec.push(['p', b, p]);
  const S = build(spec, a); if (!S) continue;
  if (!S.isStalemate()) continue; stal++;
  const sFen = S.fen();
  // 2. un-capture: B piece C (not king) now on Y captured an A piece T there
  for (const [ctype, ccolor, Y] of spec) {
    if (ccolor !== b || ctype === 'k' || ctype === 'p') continue;
    for (const T of ['q', 'r', 'b', 'n']) {
      for (const X of sqs) {
        if (spec.some(s => s[2] === X) || X === Y) continue;
        // P1: C on X, T (A) on Y; B to move; C must attack Y
        const spec1 = spec.filter(s => s[2] !== Y).concat([[ctype, b, X], [T, a, Y]]);
        const P1 = build(spec1, b); if (!P1) continue;
        if (!P1.attackers(Y, b).includes(X)) continue;
        if (!P1.isCheck()) continue;
        for (const Z of sqs) {
          if (spec1.some(s => s[2] === Z)) continue;
          const spec0 = spec.filter(s => s[2] !== Y).concat([[ctype, b, X], [T, a, Z]]);
          const P0 = build(spec0, a); if (!P0) continue;
          const f0 = P0.fen(); if (P0.isCheck() || flipInCheck(f0) || P0.isGameOver()) continue;
          if (!P0.attackers(Y, a).includes(Z)) continue;
          // the sacrificial move Z->Y
          const m = P0.moves({ verbose: true }).find(x => x.from === Z && x.to === Y); if (!m) continue;
          tested++;
          const mv = forcedStalemate(f0, { from: Z, to: Y }); if (!mv) continue;
          const k = key(f0); if (seen.has(k)) continue;
          // all forced-stalemate first moves
          const sols = P0.moves({ verbose: true }).filter(x => forcedStalemate(f0, x));
          if (sols.length > 2) continue;
          const sc = E.analyseMoves({ fen: f0 }, { maxDepth: 4, timeMs: 500 });
          const solSet = new Set(sols.map(x => x.from + x.to + (x.promotion || '')));
          const others = sc.filter(s => !solSet.has(s.move.from + s.move.to + (s.move.promotion || '')));
          if (!others.length || others[0].score > -250) continue;       // must be genuinely lost without the trick
          if (sc.length < 4) continue;
          seen.add(k);
          const g1 = new Chess(f0); g1.move(sols[0]); const rep = g1.moves({ verbose: true })[0]; g1.move(rep);
          out.push({ kind: 'save', fen: f0, line: [sols[0].san, rep.san], solutions: sols.map(x => x.san), pieces: spec0.length });
        }
      }
    }
  }
}
console.error('stalemates', stal, 'tested', tested, 'found', out.length);
console.log(JSON.stringify(out, null, 1));
