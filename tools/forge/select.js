// Turns mined candidates into verified puzzles. Usage: node select.js > data/selected.json
const fs = require('fs');
const { Chess } = require('chess.js');
const E = require('./lib/engine.js');
const C = require('./lib/coach.js');
const files = fs.readdirSync('data').filter(f => /^cand_.*\.jsonl$/.test(f));
const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const key = fen => fen.split(' ').slice(0, 4).join(' ');
const uci = m => ({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
const sync = async (fen, o) => E.analyseMoves({ fen }, o);   // same Scorer shape the app uses
function material(g, color) { let s = 0; for (const row of g.board()) for (const c of row) if (c) s += (c.color === color ? 1 : -1) * VAL[c.type]; return s; }
function pieceCount(g) { let n = 0; for (const row of g.board()) for (const c of row) if (c) n++; return n; }

// ── motif detection for a winning first move ───────────────────────────────────────────
const FILE = 'abcdefgh';
const sqXY = s => [FILE.indexOf(s[0]), +s[1] - 1];
const xySq = (x, y) => (x < 0 || x > 7 || y < 0 || y > 7) ? null : FILE[x] + (y + 1);
function rayBeyond(g, from, to) {  // pieces met continuing the ray from->to
  const [fx, fy] = sqXY(from), [tx, ty] = sqXY(to);
  const dx = Math.sign(tx - fx), dy = Math.sign(ty - fy);
  let x = tx + dx, y = ty + dy;
  while (xySq(x, y)) { const sq = xySq(x, y); const p = g.get(sq); if (p) return { sq, p }; x += dx; y += dy; }
  return null;
}
function detectMotif(fen, m) {
  const g = new Chess(fen); const mover = g.turn(); const opp = mover === 'w' ? 'b' : 'w';
  const before = new Chess(fen);
  const mv = g.move(m);
  const targets = [];
  for (const row of g.board()) for (const c of row) {
    if (!c || c.color !== opp) continue;
    if (g.attackers(c.square, mover).includes(mv.to)) targets.push({ sq: c.square, type: c.type, hang: g.attackers(c.square, opp).length === 0 });
  }
  if (mv.captured && VAL[mv.captured] >= 300 && g.attackers(mv.to, opp).length === 0 && before.attackers(mv.to, opp).length === 0) return 'hanging';
  const fork = targets.filter(t => t.type === 'k' || t.hang || VAL[t.type] >= VAL[mv.piece]);
  if (fork.length >= 2 && (mv.piece === 'n' || mv.piece === 'p' || mv.piece === 'q' || mv.piece === 'b' || mv.piece === 'r')) return 'fork';
  // discovered: one of our sliders now hits a valuable piece that it did not before (and it is not the mover)
  for (const row of g.board()) for (const c of row) {
    if (!c || c.color !== opp || VAL[c.type] < 300) continue;
    const now = g.attackers(c.square, mover).filter(s => s !== mv.to);
    const was = before.attackers(c.square, mover);
    if (now.some(s => !was.includes(s) && s !== mv.from)) return 'discovered';
  }
  // pin / skewer by the moved slider
  if (['b', 'r', 'q'].includes(mv.piece)) {
    for (const t of targets) {
      const behind = rayBeyond(g, mv.to, t.sq);
      if (behind && behind.p.color === opp) {
        if (VAL[behind.p.type] > VAL[t.type] || behind.p.type === 'k') return behind.p.type === 'k' ? 'pin' : 'pin';
        if (VAL[t.type] > VAL[behind.p.type] && VAL[t.type] >= 500) return 'skewer';
      }
    }
  }
  if (mv.captured && g.attackers(mv.to, opp).length === 0 && VAL[mv.captured] >= 300) return 'hanging';
  return 'combination';
}

// ── mating pattern detection on the final position ──────────────────────────────────────
function mateTheme(finalG, lastMove) {
  const loser = finalG.turn(), winner = loser === 'w' ? 'b' : 'w';
  let ksq; for (const row of finalG.board()) for (const c of row) if (c && c.type === 'k' && c.color === loser) ksq = c.square;
  const [kx, ky] = sqXY(ksq);
  const back = loser === 'w' ? 0 : 7;
  const nbrs = []; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) { const s = xySq(kx + dx, ky + dy); if (s) nbrs.push(s); }
  const own = nbrs.filter(s => { const p = finalG.get(s); return p && p.color === loser; });
  const piece = lastMove.piece;
  const rank = ksq[1];
  if (piece === 'n' && own.length === nbrs.length) return 'smothered';
  if (piece === 'n') return 'knight-mate';
  if (piece === 'p') return 'pawn-mate';
  if (piece === 'b') return 'bishop-mate';
  if ((piece === 'r' || piece === 'q') && ky === back && lastMove.to[1] === rank && own.length >= 2 && nbrs.filter(s => s[1] !== rank).every(s => { const p = finalG.get(s); return (p && p.color === loser) || finalG.attackers(s, winner).length > 0; })) return 'back-rank';
  if (piece === 'q') {
    const [qx, qy] = sqXY(lastMove.to);
    const adj = Math.max(Math.abs(qx - kx), Math.abs(qy - ky)) === 1;
    const bishop = finalG.attackers(lastMove.to, winner).some(s => finalG.get(s)?.type === 'b');
    if ((lastMove.to === 'f7' || lastMove.to === 'f2') && bishop) return 'scholar';
    const kingSupports = finalG.attackers(lastMove.to, winner).some(s => finalG.get(s)?.type === 'k');
    if (adj && kingSupports) return 'queen-king';
    return 'queen-piece';
  }
  if (piece === 'r') {
    let rooks = 0; for (const row of finalG.board()) for (const c of row) if (c && c.color === winner && c.type === 'r') rooks++;
    return rooks >= 2 ? 'two-rooks' : 'rook-mate';
  }
  return 'mating';
}

async function principalLine(fen, n, goal) {
  const line = []; const g = new Chess(fen);
  for (let i = 0; i < n; i++) {
    const sc = await sync(g.fen(), { maxDepth: C_depth(goal, n - i), timeMs: 900 });
    if (!sc.length) break;
    const m = sc[0].move; const mv = g.move({ from: m.from, to: m.to, promotion: m.promotion }); line.push(mv.san);
    if (g.isGameOver()) break;
    const d = await sync(g.fen(), { maxDepth: 5, timeMs: 500 });
    if (!d.length) break;
    const dm = d[0].move; const dv = g.move({ from: dm.from, to: dm.to, promotion: dm.promotion }); line.push(dv.san);
  }
  return line;
}
const C_depth = (goal, remaining) => (goal === 'mate' ? Math.max(4, remaining * 2 + 1) : 5);

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const sideName = (fen) => (fen.split(' ')[1] === 'w' ? 'White' : 'Black');

(async () => {
  const seen = new Set(); const mates = [], tactics = [];
  for (const f of files) for (const lineText of fs.readFileSync('data/' + f, 'utf8').split('\n')) {
    if (!lineText.trim()) continue;
    const r = JSON.parse(lineText);
    const k = key(r.fen); if (seen.has(k)) continue; seen.add(k);
    const [b, s2] = r.top; const mn = E.mateIn(b[1]);
    if (mn !== null && mn > 0 && mn <= 3) {
      const second = s2 ? E.mateIn(s2[1]) : null;
      const solutions = r.top.filter(t => { const m = E.mateIn(t[1]); return m !== null && m > 0 && m <= mn; }).length;
      if (solutions <= 2 || mn === 1) mates.push({ ...r, n: mn, solutions });
    } else if (mn === null && b[1] >= 200 && b[1] < 3000) {
      tactics.push(r);
    }
  }
  console.error('mate candidates', mates.length, 'tactic candidates', tactics.length);
  const out = [];
  // ----- mates -----
  const themeCount = {};
  mates.sort((a, b) => a.n - b.n);
  for (const r of (process.env.TACTICS_ONLY ? [] : mates)) {
    const g0 = new Chess(r.fen); const n = r.n;
    const line = await principalLine(r.fen, n, 'mate');
    const g = new Chess(r.fen); let last = null; let ok = true;
    for (const san of line) { try { last = g.move(san); } catch { ok = false; break; } }
    if (!ok || !g.isCheckmate() || line.length !== 2 * n - 1) continue;
    const theme = mateTheme(g, last);
    const tkey = n + theme; themeCount[tkey] = (themeCount[tkey] || 0) + 1;
    if (themeCount[tkey] > 7) continue;
    const mover = g0.turn();
    const first = g0.move(line[0]);
    const th = require('./theme_text.js');
    out.push(th.mate(r, n, theme, line, first, sideName(r.fen), pieceCount(new Chess(r.fen))));
  }
  // ----- tactics -----
  const motifCount = {};
  for (const r of tactics) {
    const g = new Chess(r.fen); const mover = g.turn();
    const balance = material(g, mover);
    const gain = r.top[0][1] - balance;
    if (gain < 200 || (r.top[1] && r.top[0][1] - r.top[1][1] < 150)) continue;
    if (balance > 450) continue;                                   // already crushing: not a puzzle
    const sc5 = await sync(r.fen, { maxDepth: 5, timeMs: 1000 });
    const accepted = sc5.filter(s => { const j = C.judgeMove(sc5, s.move); return j && (j.verdict === 'best' || j.verdict === 'good'); }).length;
    if (accepted > 2) continue;                                    // the learner should have to find THE idea
    const best = uci(r.top[0][0]);
    const motif = detectMotif(r.fen, best);
    motifCount[motif] = (motifCount[motif] || 0) + 1;
    if (motifCount[motif] > (motif === 'hanging' ? 5 : motif === 'combination' ? 6 : 8)) continue;
    // 3-ply line (user, opponent, user) so the gain is realised
    const line = await principalLine(r.fen, 2, 'win');
    const gg = new Chess(r.fen); let okk = true; for (const san of line.slice(0, 3)) { try { gg.move(san); } catch { okk = false; } }
    if (!okk || line.length < 3) continue;
    const th = require('./theme_text.js');
    out.push(th.tactic(r, motif, line.slice(0, 3), sideName(r.fen), pieceCount(new Chess(r.fen)), gain));
  }
  console.log(JSON.stringify(out, null, 1));
  console.error('selected', out.length, 'mates', out.filter(p => p.goal === 'mate').length, 'tactics', out.filter(p => p.goal === 'win').length);
})();
