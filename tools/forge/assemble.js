// Merge every generated source into lib/puzzleData.ts.  node assemble.js > ../lib/puzzleData.ts
const fs = require('fs');
const { Chess } = require('chess.js');
const PN = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const read = f => { try { return JSON.parse(fs.readFileSync('data/' + f, 'utf8')); } catch { return []; } };
const side = fen => (fen.split(' ')[1] === 'w' ? 'White' : 'Black');
const other = fen => (fen.split(' ')[1] === 'w' ? 'Black' : 'White');

function mirror(r) {   // swap colours and flip the board: gives the same puzzle from Black's side
  const rows = r.fen.split(' ')[0].split('/').reverse().map(row => row.split('').map(c => (/[a-z]/.test(c) ? c.toUpperCase() : /[A-Z]/.test(c) ? c.toLowerCase() : c)).join(''));
  const fen = rows.join('/') + (r.fen.split(' ')[1] === 'w' ? ' b' : ' w') + ' - - 0 1';
  const flip = sq => sq[0] + (9 - +sq[1]);
  const g0 = new Chess(r.fen); const sol = g0.moves({ verbose: true }).find(m => m.san === r.line[0]);
  const g = new Chess(fen); const m = g.move({ from: flip(sol.from), to: flip(sol.to), promotion: sol.promotion });
  const reps = g.moves({ verbose: true }); const rep = reps[0]; const line = [m.san]; if (rep) { g.move(rep); line.push(rep.san); }
  return { ...r, fen, line, solutions: r.solutions && [m.san] };
}

const saves = [];
for (const f of fs.readdirSync('data')) if (/^(stale_\d|fam_|save_[ab]).*\.json$/.test(f)) for (const r of read(f)) if (r.kind === 'save') saves.push(r);
const avoids = [];
for (const f of fs.readdirSync('data')) if (/^(stale_\d|avoid_).*\.json$/.test(f)) for (const r of read(f)) if (r.kind === 'avoid') avoids.push(r);
const uniq = (arr) => { const s = new Set(); return arr.filter(r => { const k = r.fen.split(' ').slice(0, 2).join(' '); if (s.has(k)) return false; s.add(k); return true; }); };

function dedupeIdeas(arr) {
  const seen = new Set();
  const per = {};
  return arr.filter(r => { per[r.line[0]] = (per[r.line[0]] || 0) + 1; if (per[r.line[0]] > 2) return false; const sig = r.line.join('|') + '#' + r.fen.split(' ')[0].replace(/[0-9/]/g, '').split('').sort().join(''); if (seen.has(sig)) return false; seen.add(sig); return true; });
}
const out = [];
const TT = require('./theme_text.js');
for (const p of read('selected.json')) if (p.pack !== 'tactics') { if (p.goal === 'mate' && p.n >= 2) p.lesson = TT.mateLesson(p.fen, p.line, p.theme); out.push(p); }
for (const p of read('tactics_sel.json')) out.push(p);
for (const p of read('extras.json')) out.push(p);

// stalemate escapes (every other one is mirrored so the learner plays both colours)
let si = 0;
dedupeIdeas(uniq(saves)).slice(0, 14).forEach((r0, i) => {
  const r = i % 2 === 1 ? mirror(r0) : r0;
  const g = new Chess(r.fen); const mv = g.moves({ verbose: true }).find(m => m.san === r.line[0]);
  si++;
  out.push({
    id: `save-${String(si).padStart(2, '0')}`, pack: 'stalemate-save', title: 'Escape with a stalemate', fen: r.fen, goal: 'stalemate', n: 1,
    diff: r.pieces <= 4 ? 2 : 3, theme: 'stalemate-save',
    prompt: `${side(r.fen)} to move. You are losing, but you can still draw. Find the move that forces stalemate.`,
    line: r.line,
    lesson: `${r.line[0]}! After this move every reply leaves ${side(r.fen)} with no legal move while the king is not in check. That is stalemate, a draw, even though ${other(r.fen)} is far ahead. When you are lost, look for a way to run out of moves.`,
    hints: ['You cannot win, so aim for a draw. Stalemate happens when you have no legal move and your king is not in check.', `Try moving your ${PN[mv.piece]} from ${mv.from}. It has to be a sacrifice.`],
  });
});

// "do not stalemate" puzzles
let ai = 0;
const av = uniq(avoids);
const spread = (arr, k) => { if (arr.length <= k) return arr; const step = arr.length / k; return Array.from({ length: k }, (_, i) => arr[Math.floor(i * step)]); };
const rank = r => -(r.stales.length) + r.mates.length * 3 + r.pieces * 0.2;
const a1 = av.filter(r => r.n === 1 && r.mates.length === 1).sort((x, y) => rank(x) - rank(y));
const a2 = av.filter(r => r.n === 2).sort((x, y) => rank(x) - rank(y));
const byN = [spread(a1.slice(0, 60), 8), spread(a2.slice(0, 30), 5)].flat();
for (const r of byN) {
  ai++;
  const g = new Chess(r.fen); const mv = g.moves({ verbose: true }).find(m => m.san === r.line[0]);
  const st = r.stales.find(x => /^[QRBN]/.test(x)) || r.stales[0];
  out.push({
    id: `avoid-${String(ai).padStart(2, '0')}`, pack: 'stalemate-avoid', title: r.n === 1 ? 'Mate, not stalemate' : 'Careful, stalemate trap', fen: r.fen, goal: 'avoid', n: r.n,
    diff: r.n === 1 ? 1 : 2, theme: 'stalemate-avoid',
    prompt: `${side(r.fen)} to move. Checkmate in ${r.n}. Some tempting moves give stalemate: a draw!`,
    line: r.line,
    lesson: r.n === 1
      ? `${r.line[0]} is checkmate. ${typeof st === 'string' ? st : ''} looks just as natural, but it leaves ${other(r.fen)} with no legal move and no check: stalemate, a draw. Before every attacking move, count the squares the enemy king can still use.`
      : `${r.line.join(' ')} is mate. ${st} would be stalemate: the king has no move and is not in check. A quiet move that leaves the king one square keeps the win alive.`,
    hints: ['Check how many moves the enemy king has after your move. Zero moves and no check means a draw.', `Try moving your ${PN[mv.piece]} from ${mv.from}.`],
  });
}

// order inside each pack: easier first (stable), then re-number nothing (ids stay)
const order = ['mate1', 'mate2', 'mate3', 'tactics', 'stalemate-save', 'stalemate-avoid', 'endgames'];
const isClassic = p => (p.classic ? 0 : 1);
out.sort((a, b) => order.indexOf(a.pack) - order.indexOf(b.pack) || a.diff - b.diff || isClassic(a) - isClassic(b));
for (const p of out) delete p.classic;
console.log(`// GENERATED by tools/forge/assemble.js - do not edit by hand. ${out.length} puzzles, each verified by tools/forge/verify.js.\nimport type { Puzzle } from './puzzles';\n\nexport const PUZZLES: Puzzle[] = ${JSON.stringify(out, null, 1)};`);
console.error('puzzles', out.length, 'save', si, 'avoid', ai);
