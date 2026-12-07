// Hand-picked classics and endgame drills. Everything here is verified by verify.js like the mined puzzles.
const { Chess } = require('chess.js');
const E = require('./lib/engine.js');
const PN = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

function play(moves, from) { const g = new Chess(from); for (const m of moves) g.move(m); return g; }
const lineFrom = (fen, moves) => { const g = new Chess(fen); const out = []; for (const m of moves) out.push(g.move(m).san); return out; };

const legal = play(['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1', 'Bxf7+', 'Ke7']).fen();
const CLASSICS = [
  { id: 'mate1-c01', title: 'Fool’s mate', theme: 'queen-piece', fen: play(['f3', 'e5', 'g4']).fen(), moves: ['Qh4#'],
    text: 'The quickest mate in chess: White opened the f- and g-pawns and left the king’s diagonal open. The queen checks from h4 and nothing can block or capture.', diff: 1 },
  { id: 'mate1-c02', title: 'Scholar’s mate', theme: 'scholar', fen: play(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6']).fen(), moves: ['Qxf7#'],
    text: 'The queen and bishop both aim at f7, the weakest square in Black’s camp (only the king guards it). Qxf7 is protected by the bishop, so the king cannot take it.', diff: 1 },
  { id: 'mate1-c03', title: 'Smothered mate', theme: 'smothered', fen: '6rk/6pp/8/6N1/8/8/8/7K w - - 0 1', moves: ['Nf7#'],
    text: 'The black king is smothered by its own rook and pawns. A knight check cannot be blocked, and the king has no square to run to.', diff: 1 },
  { id: 'mate1-c04', title: 'Légal’s mate', theme: 'knight-mate', fen: legal, moves: ['Nd5#'],
    text: 'White gave up the queen to pull the black king into the open. Now two knights and a bishop mate together: the bishop on f7 covers e8 and e6, the knight on e5 covers d7 and f7, and Nd5 gives the check.', diff: 2 },
  { id: 'mate1-c05', title: 'Anastasia’s mate', theme: 'rook-mate', fen: '4r3/4N1pk/8/8/8/8/8/1K1R4 w - - 0 1', moves: ['Rh1#'],
    text: 'The knight takes away g8 and g6 while the black pawn on g7 blocks its own king. The rook then checks down the h-file and every square is covered.', diff: 2 },
  { id: 'mate1-c06', title: 'Arabian mate', theme: 'rook-mate', fen: '7k/4R3/5N2/8/8/8/8/6K1 w - - 0 1', moves: ['Rh7#'],
    text: 'Rook and knight against a king in the corner. The knight guards the rook on h7 and also covers g8; the rook covers g7. The king cannot capture the rook because it is protected.', diff: 2 },
];

// Endgame drills: the learner plays the winning side against Zeno's best defence.
const DRILLS = [
  { id: 'end-01', title: 'King and queen: cut the king off', fen: '8/8/8/3k4/8/8/8/3QK3 w - - 0 1', n: 10, diff: 1,
    prompt: 'White to move. Checkmate with the queen and king in 10 moves or fewer.',
    lesson: 'Use the queen to fence the king in a smaller and smaller box (a knight’s move away works best), then bring your king closer. Watch out for stalemate: leave the enemy king one square to move to until the last move.',
    hints: ['Don’t check at once. Place the queen a knight’s move from the king so the box shrinks without letting it out.', 'Bring your own king up to help; mate needs both king and queen.'] },
  { id: 'end-02', title: 'King and queen: the corner trap', fen: '7k/8/8/8/8/8/8/KQ6 w - - 0 1', n: 12, diff: 2,
    prompt: 'White to move. The black king is in the corner: mate in 12 moves or fewer, but do not stalemate!',
    lesson: 'With the king in the corner, many queen moves leave Black without a legal move: that is stalemate, a draw. Always count the squares the king can still use before you move.',
    hints: ['Keep your queen at a distance first, then walk your king over.', 'Before each move ask: will Black still have a legal move?'] },
  { id: 'end-03', title: 'King and rook: the box method', fen: '8/8/8/3k4/8/8/8/R3K3 w - - 0 1', n: 20, diff: 2,
    prompt: 'White to move. Checkmate with king and rook in 20 moves or fewer.',
    lesson: 'The rook cuts the king off along a rank or file; then your king walks to the opposition (two squares away, facing the enemy king) and the rook checks along the edge for mate.',
    hints: ['Use the rook to cut off the king along a file or rank, then step your own king forward.', 'Take the opposition: stand two squares in front of the king, then give the rook check on the edge.'] },
  { id: 'end-04', title: 'Two rooks: the ladder', fen: '8/8/8/4k3/8/8/R7/1R2K3 w - - 0 1', n: 8, diff: 1,
    prompt: 'White to move. Checkmate with two rooks in 8 moves or fewer.',
    lesson: 'One rook checks on a rank while the other covers the next rank. Alternate: each check pushes the king one rank closer to the edge, like climbing a ladder. The last check is mate.',
    hints: ['Put a rook on a rank next to the king to cut it off, then check with the other rook one rank further.', 'The rooks must not stand on the same rank/file where the king can attack them.'] },
];

function drillLine(d) {
  const g = new Chess(d.fen); const line = [];
  for (let i = 0; i < d.n && !g.isGameOver(); i++) {
    const sc = E.analyseMoves({ fen: g.fen() }, { maxDepth: 7, timeMs: 1500 });
    const m = sc[0].move; line.push(g.move({ from: m.from, to: m.to, promotion: m.promotion }).san);
    if (g.isGameOver()) break;
    const dd = E.analyseMoves({ fen: g.fen() }, { maxDepth: 5, timeMs: 500 });
    const dm = dd[0].move; line.push(g.move({ from: dm.from, to: dm.to, promotion: dm.promotion }).san);
  }
  return { line, mate: g.isCheckmate(), stalemate: g.isStalemate() };
}

exports.build = () => {
  const out = [];
  for (const c of CLASSICS) {
    const line = lineFrom(c.fen, c.moves);
    const first = new Chess(c.fen).move(c.moves[0]);
    out.push({ id: c.id, pack: 'mate1', title: c.title, fen: c.fen, goal: 'mate', n: 1, diff: c.diff, theme: c.theme,
      prompt: `${c.fen.split(' ')[1] === 'w' ? 'White' : 'Black'} to move. Checkmate in 1. A famous pattern.`, line,
      lesson: `${line[0]} is checkmate. ${c.text}`,
      hints: ['Look for checks. A famous mating pattern is hiding here.', `Try moving your ${PN[first.piece]} from ${first.from}.`], classic: true });
  }
  for (const d of DRILLS) {
    const r = drillLine(d);
    if (!r.mate) { console.error('DRILL FAILED to mate within limit:', d.id, r.line.join(' ')); continue; }
    out.push({ id: d.id, pack: 'endgames', title: d.title, fen: d.fen, goal: 'drill', n: d.n, diff: d.diff, theme: 'mating', prompt: d.prompt, line: r.line, lesson: d.lesson, hints: d.hints });
    console.error('drill', d.id, 'mate in', Math.ceil(r.line.length / 2), r.line.join(' '));
  }
  return out;
};
if (require.main === module) console.log(JSON.stringify(exports.build(), null, 1));
