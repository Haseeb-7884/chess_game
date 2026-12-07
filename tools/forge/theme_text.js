// Plain-English titles, prompts, hints and lessons for mined puzzles.
const { Chess } = require('chess.js');
const THEMES = {
  'back-rank': ['Back-rank mate', 'The king is trapped on its own back rank behind its own pawns, so a check along the rank cannot be blocked or escaped.'],
  smothered: ['Smothered mate', 'The king is boxed in by its own pieces, so a knight check (which cannot be blocked) is mate.'],
  scholar: ['Queen and bishop mate', 'The queen gives mate on a square the bishop also guards, so the king cannot take her.'],
  'queen-king': ['Queen supported by the king', 'The queen checks next to the enemy king and your own king guards her, so she cannot be captured.'],
  'queen-piece': ['Queen mate', 'The queen checks with another piece guarding her, and every square next to the king is covered.'],
  'rook-mate': ['Rook mate', 'The rook gives check while your other pieces take away the king’s escape squares.'],
  'two-rooks': ['Two-rook mate', 'Two rooks work together: one cuts the king off, the other delivers the check.'],
  'knight-mate': ['Knight mate', 'No piece can block a knight check, and the king has no flight square left.'],
  'bishop-mate': ['Bishop mate', 'The bishop checks on a diagonal while the king’s escape squares are covered.'],
  'pawn-mate': ['Pawn mate', 'A pawn delivers the final check. Pawns capture diagonally, so the king cannot go anywhere.'],
  mating: ['Checkmate', 'The king is in check and has no escape: that is checkmate.'],
  fork: ['Fork', 'One piece attacks two targets at once. The opponent can only save one of them.'],
  pin: ['Pin', 'The pinned piece cannot move without exposing something more valuable behind it.'],
  skewer: ['Skewer', 'The valuable piece in front has to move, and then you capture the piece behind it.'],
  discovered: ['Discovered attack', 'Moving one piece uncovers an attack by another. The opponent faces two threats at once.'],
  hanging: ['Free piece', 'A piece was left unprotected. Before every move, ask: what is attacked, and what is defended?'],
  combination: ['Combination', 'A short sequence of forcing moves (checks, captures and threats) wins material.'],
};
const PN = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
let counter = {};
const nextId = (pre) => { counter[pre] = (counter[pre] || 0) + 1; return `${pre}-${String(counter[pre]).padStart(2, '0')}`; };
const firstMoveInfo = (fen, san) => { const g = new Chess(fen); const m = g.move(san); return m; };
function diffFor(n, pieces, quiet) { let d = n; if (pieces > 20) d += 1; if (quiet) d += 0.5; return d <= 1.5 ? 1 : d <= 2.6 ? 2 : 3; }

exports.mate = (r, n, theme, line, first, side, pieces) => {
  const [name, text] = THEMES[theme];
  const quiet = !first.san.includes('+') && !first.san.includes('#');
  const mateSan = line[line.length - 1];
  const pack = `mate${n}`;
  const lesson = n === 1
    ? `${mateSan} is checkmate. ${text}`
    : `The idea starts with ${line[0]}${quiet ? ', a quiet move that takes away the king’s options' : ', a forcing check'}. After ${line.join(' ')} it is mate. ${text}`;
  return {
    id: nextId(pack), pack, title: name, fen: r.fen, goal: 'mate', n, diff: diffFor(n, pieces, quiet), theme,
    prompt: `${side} to move. Checkmate in ${n}.`,
    line,
    lesson,
    hints: [
      n === 1 ? 'Look for checks. Which of your pieces can give check, and is there any escape for the king?' : quiet ? 'The first move is not a check. Think about which escape squares the king needs and take them away.' : 'Start with the forcing moves: checks leave the opponent little choice.',
      `Try moving your ${PN[first.piece]} from ${first.from}.`,
    ],
  };
};

exports.tactic = (r, motif, line, side, pieces, gain) => {
  const [name, text] = THEMES[motif];
  const m = firstMoveInfo(r.fen, line[0]);
  const gainPawns = Math.round(gain / 100);
  const lesson = `${line[0]} wins about ${gainPawns === 1 ? 'a pawn' : gainPawns + ' pawns’ worth of material'}: ${line.join(' ')}. ${text}`;
  return {
    id: nextId('tactics'), pack: 'tactics', title: name, fen: r.fen, goal: 'win', n: 2, diff: motif === 'hanging' ? 1 : motif === 'fork' ? 2 : 3, theme: motif,
    prompt: `${side} to move. Win material.`,
    line,
    lesson,
    hints: [
      motif === 'hanging' ? 'Before anything else: is any enemy piece left without protection?' : motif === 'fork' ? 'One piece can attack two valuable targets at once. Look at knight and queen jumps.' : motif === 'pin' || motif === 'skewer' ? 'Look at lines: bishops, rooks and queens along a file, rank or diagonal.' : 'Look for forcing moves: checks, captures and threats.',
      `Try moving your ${PN[m.piece]} from ${m.from}.`,
    ],
  };
};

exports.THEMES = THEMES;
exports.mateLesson = (fen, line, theme) => {
  const n = (line.length + 1) / 2; const text = THEMES[theme][1];
  if (n === 1) return `${line[0]} is checkmate. ${text}`;
  const g = new Chess(fen); const first = g.move(line[0]); const reply = g.move(line[1]);
  const sac = reply.captured && reply.to === first.to;
  const check = /[+#]/.test(line[0]);
  const kind = sac ? 'a sacrifice, but the attack cannot be stopped: whatever the opponent does, the mate follows'
    : check ? 'a forcing check: the opponent has very few answers'
    : first.captured ? 'a forcing capture that opens the way'
    : 'a quiet move that takes away the king’s options: whatever the opponent does, the mate follows';
  return `The full line is ${line.join(' ')}. ${line[0]} is ${kind}. ${text}`;
};
