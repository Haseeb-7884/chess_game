const { COURSES } = require('./lib/repertoire.js');
const { Chess } = require('chess.js');
let bad = 0, n = 0, plies = 0;
for (const c of COURSES) for (const v of c.variations) {
  n++;
  const g = new Chess();
  let i = 0;
  try { for (const san of v.moves) { g.move(san); i++; } plies += v.moves.length; }
  catch (e) { bad++; console.log('ILLEGAL', c.id, v.id, 'at ply', i, 'move', v.moves[i], '| after:', v.moves.slice(Math.max(0,i-3), i).join(' ')); }
  for (const k of Object.keys(v.notes)) if (+k >= v.moves.length) console.log('note beyond line', v.id, k);
  // notes should sit on the right side's turn? just report count
}
console.log(n, 'variations,', plies, 'plies,', bad, 'illegal');
