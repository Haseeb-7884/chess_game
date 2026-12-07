import { Chess, type Square } from 'chess.js';

/**
 * Chess knowledge base for the "learn as you play" feature (Play vs Computer only):
 * openings, recognised from the position on the board, and formations (structures such as a
 * fianchetto or castling). Every entry is also a small interactive lesson.
 */
export type Lesson = {
  id: string;
  kind: 'opening' | 'formation';
  name: string;
  family: string;
  /** Whose idea it is (the colour that "plays" the opening / builds the formation). */
  side: 'w' | 'b';
  /** Main line in SAN, from the starting position. */
  moves: string[];
  /** One or two plain-English sentences. */
  idea: string;
  keyIdeas: string[];
  /** Hand-written comments keyed by ply (0 = White's first move). Other plies are explained automatically. */
  notes?: Record<number, string>;
  /** Very general openings are collected silently (no pop-up). */
  minor?: boolean;
};

const OPEN = 'Open games · 1.e4 e5';
const SEMI = 'Semi-open defences · 1.e4';
const QP = 'Queen’s pawn · 1.d4';
const FLANK = 'Flank openings';
const FORM = 'Formations';

function mk(
  id: string,
  kind: Lesson['kind'],
  name: string,
  family: string,
  side: 'w' | 'b',
  moves: string,
  idea: string,
  keyIdeas: string[],
  notes?: Record<number, string>,
  minor?: boolean
): Lesson {
  return { id, kind, name, family, side, moves: moves.split(' '), idea, keyIdeas, notes, minor };
}
const op = (id: string, name: string, family: string, side: 'w' | 'b', moves: string, idea: string, keyIdeas: string[], notes?: Record<number, string>, minor?: boolean) =>
  mk(id, 'opening', name, family, side, moves, idea, keyIdeas, notes, minor);

export const OPENINGS: Lesson[] = [
  // ── 1.e4 e5 ──────────────────────────────────────────────────────────────
  op('open-game', 'Open Game', OPEN, 'w', 'e4 e5', 'Both sides grab the centre with a pawn. Pieces get active quickly and the game opens up.', ['Fight for the centre with pawns', 'Bring out knights before bishops', 'Castle early'], undefined, true),
  op('italian', 'Italian Game', OPEN, 'w', 'e4 e5 Nf3 Nc6 Bc4', 'White develops fast and aims the bishop at f7, Black’s weakest square early in the game.', ['Bishop on c4 eyes f7', 'Knight on f3 attacks e5', 'Castle, then build the centre with c3 and d4'], { 4: 'The bishop looks straight at f7. Only the king guards it, so it is a target.' }),
  op('giuoco-piano', 'Giuoco Piano', OPEN, 'w', 'e4 e5 Nf3 Nc6 Bc4 Bc5', 'The “quiet game”: both sides develop evenly and the fight is for the centre (c3 and d4 come next).', ['Mirror development', 'Prepare c3 + d4', 'Keep the king safe'], { 5: 'Black copies White: the bishop eyes f2.' }),
  op('evans-gambit', 'Evans Gambit', OPEN, 'w', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4', 'A gambit: White offers the b-pawn to build a big centre with c3 and d4 while gaining time.', ['Sacrifice a pawn for speed', 'Then c3 and d4', 'Open lines toward f7'], { 6: 'If Black takes b4, White plays c3 and d4 and gets a huge centre with tempo.' }),
  op('two-knights', 'Two Knights Defence', OPEN, 'b', 'e4 e5 Nf3 Nc6 Bc4 Nf6', 'Black counterattacks instead of defending passively. Sharp play follows, especially after Ng5.', ['Develop with a threat on e4', 'Be careful about f7', 'Play ...d5 to hit back'], undefined),
  op('fried-liver', 'Fried Liver Attack', OPEN, 'w', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7', 'A famous trap: White sacrifices a knight on f7 to drag Black’s king into the open. Beautiful, but risky for both sides.', ['Double attack on f7', 'Knight sacrifice drags the king out', 'Black must defend accurately'], { 6: 'Knight and bishop both aim at f7. Black must watch out for Nxf7.', 10: 'The knight takes f7 and forks the queen and rook, while the king is dragged into the open.' }),
  op('ruy-lopez', 'Ruy Lopez', OPEN, 'w', 'e4 e5 Nf3 Nc6 Bb5', 'White puts pressure on the knight that guards e5. A slow, strategic fight and a favourite at the top level.', ['Pressure the defender of e5', 'Castle, then c3 and d4', 'Long-term plans over quick tricks'], { 4: 'The bishop attacks the knight that protects the e5 pawn.' }),
  op('scotch', 'Scotch Game', OPEN, 'w', 'e4 e5 Nf3 Nc6 d4', 'White opens the centre at once to get active pieces and space.', ['Open the centre immediately', 'Recapture with the knight on d4', 'Fast development'], { 4: 'White strikes at the centre before Black is ready.' }),
  op('four-knights', 'Four Knights Game', OPEN, 'w', 'e4 e5 Nf3 Nc6 Nc3 Nf6', 'Every knight comes out. Solid, symmetrical and easy to understand.', ['Develop knights first', 'Bishops follow', 'Castle and fight for d4/d5'], undefined),
  op('petrov', 'Petrov’s Defence', OPEN, 'b', 'e4 e5 Nf3 Nf6', 'Black mirrors White and attacks e4 straight back. Very solid and hard to beat.', ['Counterattack e4', 'Solid and symmetrical', 'Avoid early pawn grabs'], undefined),
  op('philidor', 'Philidor Defence', OPEN, 'b', 'e4 e5 Nf3 d6', 'Black protects e5 with a pawn. Safe, but a little passive: Black waits for chances later.', ['Support e5 with ...d6', 'Solid pawn chain', 'Counterattack later with ...f5 or ...exd4'], undefined),
  op('kings-gambit', 'King’s Gambit', OPEN, 'w', 'e4 e5 f4', 'White sacrifices the f-pawn for open lines and a fast attack. Old-school, romantic chess.', ['Open the f-file', 'Pawn for activity', 'Dangerous but double-edged'], { 2: 'White offers the f-pawn to rip open the position for an attack.' }),
  op('vienna', 'Vienna Game', OPEN, 'w', 'e4 e5 Nc3', 'A flexible start that keeps f4 in reserve for a later attack.', ['Develop the knight first', 'Keep f4 in reserve', 'Flexible plans'], undefined),
  // ── Semi-open ────────────────────────────────────────────────────────────
  op('sicilian', 'Sicilian Defence', SEMI, 'b', 'e4 c5', 'Black fights for d4 with a side pawn, leading to sharp, unbalanced games. The most popular answer to 1.e4.', ['Don’t copy: fight from the flank', 'Trade the c-pawn for White’s d-pawn', 'Play for a win with Black'], { 1: 'Instead of copying with e5, Black attacks the centre from the side.' }),
  op('open-sicilian', 'Open Sicilian', SEMI, 'w', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4', 'After the pawns are traded White’s knight sits on d4. The game is open and both sides often attack on opposite wings.', ['Lead in development', 'Castle on opposite sides', 'Attack fast'], { 6: 'The d-pawn is traded for Black’s c-pawn, opening lines for White’s pieces.' }),
  op('najdorf', 'Najdorf Sicilian', SEMI, 'b', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'The most famous Sicilian. ...a6 stops White’s pieces landing on b5 and prepares ...e5 or ...b5.', ['...a6 controls b5', 'Prepare ...e5 or ...b5', 'Rich counterattacking chances'], { 9: 'A tiny pawn move with big purpose: it takes b5 away from White’s pieces.' }),
  op('dragon', 'Dragon Sicilian', SEMI, 'b', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6', 'Black fianchettoes a bishop on g7. The long diagonal breathes fire like a dragon.', ['Bishop on the long diagonal', 'Castle kingside', 'Fight for the c-file'], { 9: 'The g-pawn moves so the bishop can live on g7.' }),
  op('alapin', 'Alapin Sicilian', SEMI, 'w', 'e4 c5 c3', 'White prepares d4 to build a big centre and avoids the sharpest theory.', ['Prepare d4', 'Keep it simple', 'Take space'], undefined),
  op('french', 'French Defence', SEMI, 'b', 'e4 e6', 'Black prepares ...d5 to challenge the centre. A solid pawn structure, but the c8 bishop can get locked in.', ['Play ...e6 then ...d5', 'Solid pawn chain', 'Free the light bishop later'], { 1: 'Black plans ...d5 next, hitting e4.' }),
  op('french-advance', 'French Advance', SEMI, 'w', 'e4 e6 d4 d5 e5', 'White gains space by pushing e5 and locks the centre.', ['Space on the kingside', 'Black attacks the pawn chain with ...c5', 'Defend d4'], undefined),
  op('winawer', 'French Winawer', SEMI, 'b', 'e4 e6 d4 d5 Nc3 Bb4', 'Black pins the knight to fight over e4. Sharp and double-edged.', ['Pin the knight', 'Fight for e4', 'Pawn-structure battles'], undefined),
  op('caro-kann', 'Caro-Kann Defence', SEMI, 'b', 'e4 c6', 'Black prepares ...d5 with a safe pawn structure and keeps the light bishop free.', ['...c6 and ...d5', 'Bishop out before ...e6', 'Rock-solid'], { 1: '...c6 quietly supports the ...d5 push.' }),
  op('caro-advance', 'Caro-Kann Advance', SEMI, 'w', 'e4 c6 d4 d5 e5', 'White grabs space. Black should free the bishop with ...Bf5 before playing ...e6.', ['Space advantage', 'Black: bishop out first', 'Attack the chain with ...c5'], undefined),
  op('scandinavian', 'Scandinavian Defence', SEMI, 'b', 'e4 d5', 'Black hits the centre immediately. After exd5 Qxd5 the queen comes out early, so watch for tempo.', ['Challenge e4 at once', 'Queen comes out early', 'Develop quickly'], { 1: 'Black attacks the e4 pawn on move one.' }),
  op('pirc', 'Pirc Defence', SEMI, 'b', 'e4 d6 d4 Nf6 Nc3 g6', 'Let White build a big centre, then attack it with pieces and a fianchettoed bishop.', ['Allow a big centre', 'Bishop on g7 attacks', 'Strike with ...c5 or ...e5'], undefined),
  op('alekhine', 'Alekhine’s Defence', SEMI, 'b', 'e4 Nf6', 'Black provokes White’s pawns forward in order to attack them later.', ['Invite pawns forward', 'Undermine the centre', 'Hypermodern idea'], undefined),
  // ── 1.d4 ────────────────────────────────────────────────────────────────
  op('queens-pawn', 'Queen’s Pawn Game', QP, 'w', 'd4 d5', 'Both sides claim the centre with a pawn on d4 and d5. Solid and strategic.', ['Control the centre', 'Develop pieces calmly', 'Plan the pawn breaks c4 or e4'], undefined, true),
  op('queens-gambit', 'Queen’s Gambit', QP, 'w', 'd4 d5 c4', 'White offers the c-pawn to pull Black’s d-pawn away from the centre. It’s not a real sacrifice: if Black takes, White wins the pawn back.', ['Attack d5 from the side', 'Trade the c-pawn for a centre pawn', 'Take control of the middle'], { 2: 'c4 attacks the d5 pawn. If Black takes it, White will win the pawn back and own the centre.' }),
  op('qgd', 'Queen’s Gambit Declined', QP, 'b', 'd4 d5 c4 e6', 'Black says no thanks and holds the centre with ...e6. Solid and classic.', ['Keep d5 supported', 'Develop knights and bishop', 'Free the c8 bishop later'], { 3: 'Black refuses the pawn and defends d5 with ...e6.' }),
  op('qga', 'Queen’s Gambit Accepted', QP, 'b', 'd4 d5 c4 dxc4', 'Black takes the pawn but can’t keep it. White regains it with e3 and Bxc4 and enjoys the bigger centre.', ['Accept, then give it back', 'Hit the centre with ...c5', 'Develop quickly'], undefined),
  op('slav', 'Slav Defence', QP, 'b', 'd4 d5 c4 c6', 'Black supports d5 with a pawn but keeps the light bishop free.', ['Solid pawn on c6', 'Bishop out before ...e6', 'Hard to break down'], undefined),
  op('london', 'London System', QP, 'w', 'd4 d5 Nf3 Nf6 Bf4', 'A simple, solid setup: bishop outside the pawn chain, then e3, c3 and Bd3. Easy to learn and hard to crack.', ['Bishop out early', 'Solid pyramid of pawns', 'Same plan against almost everything'], { 4: 'The bishop comes out BEFORE e3 locks it in. That is the whole point of the London.' }),
  op('kings-indian', 'King’s Indian Defence', QP, 'b', 'd4 Nf6 c4 g6', 'Black lets White build the centre, builds a fortress and attacks later. The g7 bishop becomes a monster.', ['Fianchetto the bishop', 'Castle quickly', 'Counterattack with ...e5 or ...c5'], { 3: 'The g-pawn moves to give the bishop a diagonal on g7.' }),
  op('nimzo-indian', 'Nimzo-Indian Defence', QP, 'b', 'd4 Nf6 c4 e6 Nc3 Bb4', 'Black pins the c3 knight to stop White controlling e4.', ['Pin the knight', 'Control e4', 'Trade bishop for knight if needed'], undefined),
  op('queens-indian', 'Queen’s Indian Defence', QP, 'b', 'd4 Nf6 c4 e6 Nf3 b6', 'Black develops the bishop to b7 and fights for e4 with pieces instead of pawns.', ['Bishop on the long diagonal', 'Control e4 with pieces', 'Flexible and safe'], undefined),
  op('grunfeld', 'Grünfeld Defence', QP, 'b', 'd4 Nf6 c4 g6 Nc3 d5', 'Black hits the centre at once with ...d5, inviting White to build a big pawn centre that can then be attacked.', ['Strike with ...d5', 'Attack the pawn centre', 'Active pieces'], undefined),
  op('catalan', 'Catalan Opening', QP, 'w', 'd4 Nf6 c4 e6 g3', 'White’s bishop on g2 presses down the long diagonal against Black’s queenside.', ['Fianchetto the bishop', 'Pressure on c6/b7', 'Keep a small but lasting edge'], undefined),
  op('benoni', 'Benoni Defence', QP, 'b', 'd4 Nf6 c4 c5 d5', 'Black hits d4 with ...c5. After d5 Black gets a queenside pawn majority and active pieces.', ['Counter in the centre', 'Queenside majority', 'Active pieces'], undefined),
  op('dutch', 'Dutch Defence', QP, 'b', 'd4 f5', 'Black takes e4 under control at once and plays for a kingside attack.', ['Control e4', 'Attack on the kingside', 'Be careful about the king’s safety'], undefined),
  op('englund', 'Englund Gambit', QP, 'b', 'd4 e5', 'A tricky pawn sacrifice. If White grabs the pawn, Black has traps ready.', ['Gambit for activity', 'Traps for the greedy', 'Risky at higher levels'], undefined),
  op('trompowsky', 'Trompowsky Attack', QP, 'w', 'd4 Nf6 Bg5', 'White pins the knight early to dodge the standard theory.', ['Early bishop move', 'Pin the f6 knight', 'Take Black out of book'], undefined),
  op('budapest', 'Budapest Gambit', QP, 'b', 'd4 Nf6 c4 e5', 'A gambit: Black sacrifices a pawn for fast piece play.', ['Pawn for activity', 'Target the e5 pawn back', 'Surprise value'], undefined),
  // ── Flank ───────────────────────────────────────────────────────────────
  op('english', 'English Opening', FLANK, 'w', 'c4', 'White controls d5 from the side and keeps the game flexible.', ['Control d5', 'Flexible structure', 'Often transposes to other openings'], undefined),
  op('reti', 'Réti Opening', FLANK, 'w', 'Nf3 d5 c4', 'White develops a knight first, then attacks the centre from the flank with c4.', ['Flexible development', 'Attack d5 from the side', 'Fianchetto bishops'], undefined),
  op('bird', 'Bird’s Opening', FLANK, 'w', 'f4', 'White takes control of e5 right away. Unusual and aggressive.', ['Control e5', 'Kingside space', 'Unusual setups'], undefined),
  // ── Formations ──────────────────────────────────────────────────────────
  mk('castle-k', 'formation', 'Castling kingside', FORM, 'w', 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O', 'Castling tucks the king behind a wall of pawns and brings the rook toward the centre. Do it early!', ['Clear the squares between king and rook', 'You can’t castle out of, through or into check', 'Usually done in the first 10 moves'], { 6: 'The king hops two squares and the rook jumps over it: one move, two jobs.' }),
  mk('castle-q', 'formation', 'Castling queenside', FORM, 'w', 'd4 d5 Nc3 Nf6 Bf4 e6 Qd2 Be7 O-O-O', 'Queenside castling takes more clearing (queen, bishop and knight must move) but puts the rook in the centre fast. Great when you want to attack on the other wing.', ['Clear b1, c1 and d1 first', 'The rook lands on d1', 'Often used for attacking pawn storms'], { 8: 'Three squares to clear, but the rook lands on the open d-file and the king hides on c1.' }),
  mk('fianchetto', 'formation', 'Fianchetto', FORM, 'w', 'Nf3 Nf6 g3 d5 Bg2', 'A fianchetto parks the bishop on the long diagonal (g2/b2 for White, g7/b7 for Black) behind a pawn on g3/b3. Safe and powerful.', ['One pawn step opens the diagonal', 'Bishop sees across the whole board', 'Keep the pawns in front of the bishop'], { 2: 'The g-pawn steps up one square to open the diagonal for the bishop.', 4: 'The bishop now looks all the way down the long diagonal toward Black’s queenside.' }),
  mk('classic-centre', 'formation', 'Classical centre', FORM, 'w', 'e4 e6 d4 d5', 'Two pawns side by side on d4 and e4 (d5 and e5 for Black) grab space in the middle and give your pieces room.', ['Pawns in the centre = space', 'Support them with pieces', 'Expect your opponent to attack them'], { 2: 'Now White owns both centre squares, d4 and e4, with pawns.' }),
  mk('stonewall', 'formation', 'Stonewall', FORM, 'w', 'd4 d5 e3 e6 f4 Nf6 Nf3 c5 c3', 'A wall of pawns on c3, d4, e3 and f4 (c6, d5, e6, f5 for Black). Very solid and it gives you a firm outpost on e5.', ['Four pawns form a wall', 'The e5 square becomes a home for a knight', 'Watch your light-squared bishop'], { 8: 'The wall is complete: pawns on c3, d4, e3 and f4.' }),
];

export const LESSONS_BY_ID: Record<string, Lesson> = Object.fromEntries(OPENINGS.map((l) => [l.id, l]));
export const OPENING_COUNT = OPENINGS.filter((l) => l.kind === 'opening' && !l.minor).length;
export const FORMATION_COUNT = OPENINGS.filter((l) => l.kind === 'formation').length;

// ── Recognition ─────────────────────────────────────────────────────────────

const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ');
let index: Map<string, Lesson> | null = null;

function openingIndex(): Map<string, Lesson> {
  if (index) return index;
  const map = new Map<string, Lesson>();
  for (const lesson of OPENINGS) {
    if (lesson.kind !== 'opening') continue;
    const game = new Chess();
    for (const san of lesson.moves) game.move(san);
    const k = key(game.fen());
    const existing = map.get(k);
    if (!existing || lesson.moves.length > existing.moves.length) map.set(k, lesson);
  }
  index = map;
  return map;
}

/** The opening the current position of this game is (or transposes into), if any. */
export function detectOpening(game: Chess): Lesson | null {
  return openingIndex().get(key(game.fen())) ?? null;
}

const own = (game: Chess, square: Square, type: string, color: 'w' | 'b') => {
  const p = game.get(square);
  return !!p && p.type === type && p.color === color;
};

/** Formation ids that the given colour has on the board right now. */
export function detectFormations(game: Chess, color: 'w' | 'b'): string[] {
  const found: string[] = [];
  const mine = game.history({ verbose: true }).filter((m) => m.color === color);
  if (mine.some((m) => m.flags.includes('k'))) found.push('castle-k');
  if (mine.some((m) => m.flags.includes('q'))) found.push('castle-q');
  if (color === 'w') {
    if ((own(game, 'g2', 'b', 'w') && own(game, 'g3', 'p', 'w')) || (own(game, 'b2', 'b', 'w') && own(game, 'b3', 'p', 'w'))) found.push('fianchetto');
    if (own(game, 'e4', 'p', 'w') && own(game, 'd4', 'p', 'w')) found.push('classic-centre');
    if (own(game, 'c3', 'p', 'w') && own(game, 'd4', 'p', 'w') && own(game, 'e3', 'p', 'w') && own(game, 'f4', 'p', 'w')) found.push('stonewall');
  } else {
    if ((own(game, 'g7', 'b', 'b') && own(game, 'g6', 'p', 'b')) || (own(game, 'b7', 'b', 'b') && own(game, 'b6', 'p', 'b'))) found.push('fianchetto');
    if (own(game, 'e5', 'p', 'b') && own(game, 'd5', 'p', 'b')) found.push('classic-centre');
    if (own(game, 'c6', 'p', 'b') && own(game, 'd5', 'p', 'b') && own(game, 'e6', 'p', 'b') && own(game, 'f5', 'p', 'b')) found.push('stonewall');
  }
  return found;
}

// ── Plain-English move explanations ─────────────────────────────────────────

const PIECE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** Explains one move in simple words. `before` is the game position before the move is played. */
export function explainMove(before: Chess, san: string): string {
  const probe = new Chess(before.fen());
  const m = probe.move(san);
  const name = PIECE[m.piece];
  let text: string;
  if (m.flags.includes('k') || m.flags.includes('q')) {
    text = 'Castles: the king gets safe and the rook joins the game.';
  } else if (m.captured) {
    text = `The ${name} captures a ${PIECE[m.captured]} on ${m.to}.`;
  } else if (m.piece === 'p') {
    if (['e4', 'd4', 'e5', 'd5'].includes(m.to)) text = `Pawn to ${m.to}: claims a key centre square.`;
    else if (['c4', 'c5', 'f4', 'f5'].includes(m.to)) text = `Pawn to ${m.to}: fights for the centre from the side.`;
    else text = `Pawn to ${m.to}: helps open lines for the pieces behind it.`;
  } else if (m.piece === 'n') {
    text = `Knight to ${m.to}: develops a piece toward the centre.`;
  } else if (m.piece === 'b') {
    text = `Bishop to ${m.to}: develops a piece and opens up a long diagonal.`;
  } else if (m.piece === 'q') {
    text = `Queen to ${m.to}: the queen joins in. Be careful not to bring her out too early.`;
  } else if (m.piece === 'r') {
    text = `Rook to ${m.to}: the rook takes a more active file.`;
  } else {
    text = `King to ${m.to}.`;
  }
  if (probe.isCheckmate()) text += ' Checkmate!';
  else if (probe.isCheck()) text += ' It gives check!';
  return text;
}
