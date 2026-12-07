// Replays every puzzle through the SAME judging code the app uses. node verify.js [packFilter]
const { Chess } = require('chess.js');
const E = require('./lib/engine.js');
const P = require('./lib/puzzles.js');
const scorer = async (fen, o) => E.analyseMoves({ fen }, o);
const uci = m => ({ from: m.from, to: m.to, promotion: m.promotion });
(async () => {
  const filter = process.argv[2];
  const list = P.PUZZLE_LIST.filter(p => !filter || p.pack === filter || p.id === filter);
  let bad = 0; const t0 = Date.now();
  for (const p of list) {
    const problems = [];
    const g = new Chess(p.fen); let remaining = p.n; let moves = 0; let firstDone = false; let result = 'open';
    const first = g.moves({ verbose: true }).find(m => m.san === p.line[0]);
    if (!first) { console.log('BAD', p.id, 'first move not legal', p.line[0]); bad++; continue; }
    // exact-n check for mate puzzles
    if (p.goal === 'mate') {
      const sc = await scorer(p.fen, { maxDepth: P.depthFor('mate', p.n), timeMs: 1500 });
      const mn = E.mateIn(sc[0].score);
      if (mn !== p.n) problems.push(`best mate is ${mn} not ${p.n}`);
    }
    if (p.goal === 'avoid') {
      const stales = g.moves({ verbose: true }).filter(m => { const x = new Chess(p.fen); x.move(m); return x.isStalemate(); });
      if (!stales.length) problems.push('no stalemate trap exists');
      for (const m of stales) { const r = await P.judgeAttempt(p, p.fen, uci(m), p.n, scorer); if (r.ok || !r.stalemate) problems.push(`stalemating move ${m.san} not rejected`); }
    }
    for (let guard = 0; guard < 40 && result === 'open'; guard++) {
      const fenB = g.fen();
      let mv;
      if (!firstDone) { mv = first; firstDone = true; }
      else { const b = await P.bestMove(p, fenB, remaining, scorer); mv = b; if (!b) { result = 'nobest'; break; } }
      const res = await P.judgeAttempt(p, fenB, uci(mv), remaining, scorer);
      if (!res.ok) { problems.push(`move ${mv.san || mv.from + mv.to} rejected: ${res.why}`); result = 'rejected'; break; }
      g.move(uci(mv)); moves++; remaining = Math.max(1, p.n - moves);
      if (g.isCheckmate()) { result = p.goal === 'stalemate' ? 'wrong-mate' : 'solved'; break; }
      if (g.isStalemate()) { result = p.goal === 'stalemate' ? 'solved' : 'stalemated'; break; }
      if (g.isGameOver()) { result = 'drawn'; break; }
      if (p.goal === 'win' && moves >= p.n) { result = 'solved'; break; }
      if (p.goal === 'drill' && moves >= p.n) { result = 'out-of-moves'; break; }
      const d = await P.pickDefence(g.fen(), scorer); if (!d) { result = 'nodefence'; break; }
      g.move(uci(d));
      if (g.isStalemate()) { result = p.goal === 'stalemate' ? 'solved' : 'stalemated'; break; }
      if (g.isGameOver()) { result = g.isCheckmate() ? 'lost' : 'drawn'; break; }
      if (p.goal === 'stalemate' && moves >= 3) { result = 'unresolved'; break; }
    }
    if (result !== 'solved') problems.push('ended: ' + result);
    if (problems.length) { bad++; console.log('BAD', p.id, p.pack, p.fen, '\n   ', problems.join('\n    ')); }
  }
  console.log(`verified ${list.length} puzzles, ${bad} problems, ${Math.round((Date.now() - t0) / 1000)}s`);
})();
