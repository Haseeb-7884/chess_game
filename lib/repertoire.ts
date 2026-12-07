import { Chess } from 'chess.js';

/**
 * Opening courses for the Learn > Openings trainer. Each course is a family of lines; the learner
 * plays one side and Zeno plays the other, choosing a different reply each time so every game
 * teaches another branch of the opening. Lines are written as plain move text ("1.d4 d5 2.c4 e6")
 * and are checked for legality by tools/check-content.js.
 */
export type Variation = {
  id: string;
  name: string;
  /** What Zeno does in this line, in one friendly sentence. */
  blurb: string;
  moves: string[];
  /** Hand-written comments by ply index (0 = White's first move). Other plies are explained automatically. */
  notes: Record<number, string>;
  trap?: boolean;
};

export type Course = {
  id: string;
  name: string;
  /** The side YOU play in this course. */
  side: 'w' | 'b';
  level: 1 | 2 | 3;
  tagline: string;
  idea: string;
  plan: string[];
  variations: Variation[];
};

type Notes = Record<string, string>;

export const NOTE_PROBLEMS: string[] = [];

function parse(id: string, text: string, notes: Notes = {}): { moves: string[]; notes: Record<number, string> } {
  const moves: string[] = [];
  const byPly: Record<number, string> = {};
  const used = new Set<string>();
  for (const tok of text.trim().split(/\s+/)) {
    const san = tok.replace(/^\d+\.{1,3}/, '');
    const ply = moves.length;
    const label = `${(ply >> 1) + 1}${ply % 2 === 0 ? '.' : '...'}${san}`;
    if (notes[label]) {
      byPly[ply] = notes[label];
      used.add(label);
    }
    moves.push(san);
  }
  for (const k of Object.keys(notes)) if (!used.has(k)) NOTE_PROBLEMS.push(`${id}: note "${k}" matches no move`);
  return { moves, notes: byPly };
}

function v(id: string, name: string, blurb: string, text: string, notes: Notes = {}, trap = false): Variation {
  const p = parse(id, text, notes);
  return { id, name, blurb, moves: p.moves, notes: p.notes, trap: trap || undefined };
}

export const COURSES: Course[] = [
  // ═══ WHITE ═══════════════════════════════════════════════════════════════
  {
    id: 'queens-gambit',
    name: 'Queen’s Gambit',
    side: 'w',
    level: 2,
    tagline: 'The classic way to fight for the centre',
    idea: 'You offer the c-pawn to pull Black’s d-pawn away from the centre. It is not a real sacrifice: if Black takes, you win the pawn back and own the bigger centre.',
    plan: ['Play d4 and c4 to attack the d5 pawn', 'Develop knights and bishops quickly', 'Win the c4 pawn back if Black takes it'],
    variations: [
      v('qg-declined', 'Queen’s Gambit Declined', 'Zeno says “no thanks” with …e6 and builds a solid centre.',
        '1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Bg5 Be7 5.e3 O-O 6.Nf3 Nbd7 7.Rc1 c6 8.Bd3 dxc4 9.Bxc4 Nd5 10.Bxe7 Qxe7 11.O-O Nxc3 12.Rxc3 e5',
        { '2.c4': 'The Queen’s Gambit: you offer the c-pawn to deflect Black’s d-pawn.', '2...e6': 'Black declines the pawn and keeps a solid centre with …e6.', '4.Bg5': 'Pin the knight on f6 so Black has less pressure on d4.', '7.Rc1': 'The rook belongs on the c-file, behind your c-pawn’s fight.', '8...dxc4': 'Black finally takes on c4, which frees their position.', '9.Bxc4': 'You win the pawn back with a developing move.', '10.Bxe7': 'Trade Black’s good bishop to reduce their counterplay.' }),
      v('qg-exchange', 'Exchange Variation', 'Zeno takes on d5 and a calm, strategic game follows.',
        '1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.cxd5 exd5 5.Bg5 Be7 6.e3 c6 7.Bd3 Nbd7 8.Qc2 O-O 9.Nge2 Re8 10.O-O Nf8',
        { '4.cxd5': 'You trade c-pawn for d-pawn to give the position a clear structure.', '5.Bg5': 'Develop with a pin before Black can play …Bf5.', '7.Bd3': 'The plan: b4–b5 “minority attack” against Black’s queenside.', '9.Nge2': 'The knight goes to e2 so the f-pawn stays free for f3 and e4.' }),
      v('qg-accepted', 'Queen’s Gambit Accepted', 'Zeno takes the pawn, but cannot keep it.',
        '1.d4 d5 2.c4 dxc4 3.Nf3 Nf6 4.e3 e6 5.Bxc4 c5 6.O-O a6 7.Qe2 b5 8.Bb3 Bb7 9.Rd1 Nbd7 10.Nc3 Qb6',
        { '2...dxc4': 'Black accepts the gambit. Do not rush: the pawn will come back.', '4.e3': 'e3 opens the bishop so you can take back on c4.', '5.Bxc4': 'The pawn is regained and your bishop looks at f7.', '8.Bb3': 'Keep the bishop on the long diagonal, out of reach of …b4.' }),
      v('qg-slav', 'Slav Defence', 'Zeno defends d5 with …c6 and keeps the light bishop free.',
        '1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.a4 Bf5 6.e3 e6 7.Bxc4 Bb4 8.O-O Nbd7 9.Qe2 Bg6 10.e4 O-O 11.Bd3 Bh5',
        { '2...c6': 'The Slav: a solid pawn on c6 supports d5 without blocking the bishop.', '5.a4': 'Stop …b5, so you can win the c4 pawn back.', '10.e4': 'Now you own both d4 and e4: a big centre.' }),
      v('qg-albin', 'Albin Counter-Gambit', 'Zeno hits back with …e5! You must stay calm and develop.',
        '1.d4 d5 2.c4 e5 3.dxe5 d4 4.Nf3 Nc6 5.g3 Be6 6.Nbd2 Qd7 7.Bg2 O-O-O 8.O-O',
        { '2...e5': 'The Albin Counter-Gambit: Black strikes back at once.', '3.dxe5': 'Take the pawn. You are a pawn up.', '5.g3': 'g3 and Bg2 aim straight at the advanced d4 pawn.' }, true),
    ],
  },
  {
    id: 'london',
    name: 'London System',
    side: 'w',
    level: 1,
    tagline: 'One simple setup for almost every game',
    idea: 'A very easy opening to learn: bishop out to f4, solid pawns on c3, d4 and e3, then develop the rest. You play the same moves against nearly everything.',
    plan: ['Put the bishop on f4 BEFORE you play e3', 'Build the pawn triangle c3 – d4 – e3', 'Bring your knights to f3 and d2, then castle'],
    variations: [
      v('lon-e6', 'Against …e6 and …Bd6', 'Zeno builds a solid centre and challenges your bishop.',
        '1.d4 d5 2.Nf3 Nf6 3.Bf4 e6 4.e3 Bd6 5.Bg3 O-O 6.Nbd2 c5 7.c3 Nc6 8.Bd3 Qe7 9.O-O',
        { '3.Bf4': 'The London bishop: out BEFORE the e-pawn locks it in.', '4.e3': 'e3 supports d4 and frees your light bishop.', '5.Bg3': 'If Black challenges your bishop, step back to g3 and keep the bishop pair.', '7.c3': 'c3 gives the d4 pawn a rock-solid backup.' }),
      v('lon-bf5', 'Against …Bf5', 'Zeno copies your setup with its own bishop.',
        '1.d4 d5 2.Nf3 Nf6 3.Bf4 Bf5 4.e3 e6 5.Nbd2 Nbd7 6.c3 c6 7.Bd3 Bg6 8.Bxg6 hxg6 9.Qc2 Bd6',
        { '3...Bf5': 'A mirror image: both sides have the same idea.', '7.Bd3': 'Offer the trade of bishops; ask Black what they want to do.' }),
      v('lon-c5', 'Against …c5', 'Zeno attacks your centre from the side with …c5.',
        '1.d4 d5 2.Nf3 Nf6 3.Bf4 c5 4.e3 Nc6 5.Nbd2 cxd4 6.exd4 Bf5 7.c3 e6 8.Bb5 Bd6 9.Bxd6 Qxd6 10.O-O',
        { '3...c5': 'Black attacks d4. Do not panic; the pawn is well protected.', '6.exd4': 'Recapturing with the e-pawn opens the e-file for your rook.' }),
      v('lon-kid', 'Against the King’s Indian setup', 'Zeno plays …g6 and …Bg7, aiming at your centre from afar.',
        '1.d4 Nf6 2.Nf3 g6 3.Bf4 Bg7 4.e3 O-O 5.h3 d6 6.Be2 Nbd7 7.O-O c5 8.c3 Qc7 9.Nbd2 b6',
        { '3.Bf4': 'Same bishop, same plan: the London works against any setup.', '5.h3': 'h3 gives the bishop a retreat square if Black plays …Nh5.' }),
    ],
  },
  {
    id: 'italian',
    name: 'Italian Game',
    side: 'w',
    level: 1,
    tagline: 'Fast development and an attack on f7',
    idea: 'You develop with 1.e4 and aim your bishop at f7, Black’s weakest square. The ideas are simple and the traps are famous.',
    plan: ['Get your bishop to c4 and knight to f3', 'Castle early', 'Build the centre with c3 and d4'],
    variations: [
      v('it-piano', 'Giuoco Piano (the quiet game)', 'Zeno mirrors you with …Bc5 and a calm fight begins.',
        '1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d3 d6 6.O-O O-O 7.Re1 a6 8.Bb3 Ba7 9.h3 h6 10.Nbd2 Re8',
        { '3.Bc4': 'The Italian bishop aims at f7.', '4.c3': 'c3 prepares d4 to grab the centre.', '5.d3': 'A slow, solid plan: d3, castle, and manoeuvre the knight to f1–g3.', '8.Bb3': 'Keep the bishop safe from …a5–a4 ideas.' }),
      v('it-two-knights', 'Two Knights: 5…Na5', 'Zeno counter-attacks with …Nf6 and sharp play follows.',
        '1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ c6 7.dxc6 bxc6 8.Be2 h6 9.Nf3 e4 10.Ne5 Bd6 11.d4 exd3 12.Nxd3 Qc7',
        { '4.Ng5': 'A direct threat on f7. Black must be careful.', '5...Na5': 'The safe reply: Black attacks your bishop and wins back the pawn.', '6.Bb5+': 'Check first, then retreat; you keep an extra pawn for a while.' }),
      v('it-fried-liver', 'Fried Liver Attack', 'Zeno grabs a pawn and walks into a famous attack.',
        '1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke6 8.Nc3 Ncb4 9.Qe4 c6',
        { '4.Ng5': 'Threatens Nxf7 and puts pressure on the knight.', '6.Nxf7': 'The Fried Liver: you give a knight to drag the king into the open.', '7.Qf3+': 'The queen joins the attack with check and hits d5 as well.' }, true),
      v('it-evans', 'Evans Gambit', 'Zeno takes the pawn and you get a huge centre for it.',
        '1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.b4 Bxb4 5.c3 Ba5 6.d4 exd4 7.O-O d6 8.cxd4 Bb6 9.Nc3 Na5 10.Bg5 f6',
        { '4.b4': 'The Evans Gambit: a pawn for time and a big centre.', '5.c3': 'Hits the bishop and prepares d4.', '6.d4': 'Your pawns now roll through the centre.' }, true),
    ],
  },
  {
    id: 'ruy-lopez',
    name: 'Ruy Lopez',
    side: 'w',
    level: 3,
    tagline: 'The grandmaster’s favourite 1.e4 opening',
    idea: 'You pressure the knight that defends e5 and build slowly. It is the most studied opening in chess: patient plans beat quick tricks here.',
    plan: ['Pin the c6 knight with Bb5', 'Castle, play c3 and d4', 'Keep the bishop on the a4–e8 diagonal or b3'],
    variations: [
      v('ruy-closed', 'Closed Ruy Lopez', 'Zeno plays the main line with …a6, …Nf6, …Be7.',
        '1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.O-O Be7 6.Re1 b5 7.Bb3 d6 8.c3 O-O 9.h3 Nb8 10.d4 Nbd7',
        { '3.Bb5': 'The Ruy Lopez: pressure on the knight that guards e5.', '4.Ba4': 'Keep the pin; do not trade yet.', '6.Re1': 'Protect e4 so that your bishop can leave the diagonal safely.', '8.c3': 'Prepares d4 and gives the bishop a retreat.' }),
      v('ruy-berlin', 'Berlin Defence', 'Zeno goes for the famous “Berlin Wall” endgame.',
        '1.e4 e5 2.Nf3 Nc6 3.Bb5 Nf6 4.O-O Nxe4 5.d4 Nd6 6.Bxc6 dxc6 7.dxe5 Nf5 8.Qxd8+ Kxd8 9.Nc3 Ke8 10.h3 h5',
        { '3...Nf6': 'The Berlin: Black grabs e4 and heads for a solid endgame.', '6.Bxc6': 'Take on c6 to ruin Black’s pawn structure.', '8.Qxd8+': 'Queens come off early. Black’s king stays safe but the structure is damaged.' }),
      v('ruy-exchange', 'Exchange Variation', 'Zeno lets you trade on c6 and keep a healthy pawn majority.',
        '1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Bxc6 dxc6 5.O-O f6 6.d4 exd4 7.Nxd4 c5 8.Nb3 Qxd1 9.Rxd1 Bg4 10.f3 Be6 11.Nc3 Bd6',
        { '4.Bxc6': 'You give up the bishop pair to wreck Black’s pawns.', '6.d4': 'Open the centre: your kingside pawn majority will matter in the endgame.' }),
      v('ruy-open', 'Open Spanish', 'Zeno grabs the e4 pawn and the game turns tactical.',
        '1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.O-O Nxe4 6.d4 b5 7.Bb3 d5 8.dxe5 Be6 9.Nbd2 Nc5 10.c3 d4',
        { '5...Nxe4': 'Black takes the pawn: you will fight for the initiative.', '8.dxe5': 'Never trade your bishop for the e4 knight too soon: keep the tension.' }),
    ],
  },
  {
    id: 'scotch',
    name: 'Scotch Game',
    side: 'w',
    level: 1,
    tagline: 'Open the centre immediately',
    idea: 'Instead of a slow build-up you strike at the centre on move three. The game opens, your pieces get active fast, and there is less theory to memorise.',
    plan: ['Play d4 on move 3 and recapture with the knight', 'Develop quickly, castle', 'Use the open lines for your bishops and queen'],
    variations: [
      v('sco-four-knights', 'Scotch Four Knights / Mieses', 'Zeno develops its knight and the centre opens up.',
        '1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nf6 5.Nxc6 bxc6 6.e5 Qe7 7.Qe2 Nd5 8.c4 Ba6 9.b3 g5',
        { '3.d4': 'The Scotch: break the centre at once.', '4.Nxd4': 'Your knight lands on the best square in the centre.', '6.e5': 'Gain space and kick the knight; Black must be careful.' }),
      v('sco-classical', 'Classical (4…Bc5)', 'Zeno attacks your knight with the bishop.',
        '1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Bc5 5.Be3 Qf6 6.c3 Nge7 7.Bc4 O-O 8.O-O Bb6 9.Nc2 Ne5',
        { '4...Bc5': 'Black attacks the knight. Defend it with a developing move.', '5.Be3': 'Develops and defends the knight on d4.' }),
      v('sco-gambit', 'Scotch Gambit', 'Zeno lets you play Bc4 and a lively fight begins.',
        '1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Bc4 Nf6 5.e5 d5 6.Bb5 Ne4 7.Nxd4 Bd7 8.Bxc6 bxc6 9.O-O Be7 10.f3 Ng5',
        { '4.Bc4': 'Develop first and take back the pawn later: the Scotch Gambit.', '5.e5': 'Attack the knight to gain time.' }, true),
      v('sco-nxd4', 'Queen trade (4…Nxd4)', 'Zeno trades knights and queens early.',
        '1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nxd4 5.Qxd4 d6 6.Bd3 Nf6 7.O-O Be7 8.Nc3 O-O 9.Bg5 c6 10.Rae1',
        { '5.Qxd4': 'Your queen is centralised. Beware of …Nc6 later: develop with tempo.' }),
    ],
  },
  {
    id: 'english',
    name: 'English Opening',
    side: 'w',
    level: 2,
    tagline: 'Flexible, modern and hard to prepare against',
    idea: 'You start with 1.c4 and control the d5 square from the side. You can build almost any structure afterwards, so Zeno never knows what is coming.',
    plan: ['Control d5 with the c-pawn', 'Fianchetto your king’s bishop', 'Choose a plan based on Black’s setup'],
    variations: [
      v('eng-reversed', 'Reversed Sicilian (…e5)', 'Zeno takes the centre with …e5. You play a Sicilian a move ahead.',
        '1.c4 e5 2.Nc3 Nf6 3.Nf3 Nc6 4.g3 d5 5.cxd5 Nxd5 6.Bg2 Nb6 7.O-O Be7 8.a3 O-O 9.b4 Be6 10.Rb1',
        { '1.c4': 'The English: control d5 from the flank.', '4.g3': 'Fianchetto the bishop: it will watch the long diagonal.', '9.b4': 'Gain space on the queenside; a Sicilian structure with an extra tempo.' }),
      v('eng-symmetrical', 'Symmetrical (…c5)', 'Zeno copies you with …c5.',
        '1.c4 c5 2.Nc3 Nc6 3.g3 g6 4.Bg2 Bg7 5.Nf3 e6 6.O-O Nge7 7.d3 O-O 8.a3 d5 9.Rb1',
        { '5.Nf3': 'A flexible knight move; the plan is d3, a3 and Rb1/b4.' }),
      v('eng-qgd', 'Transposes to a Queen’s Gambit', 'Zeno plays …e6 and …d5 and the game becomes a QGD.',
        '1.c4 Nf6 2.Nc3 e6 3.Nf3 d5 4.d4 Be7 5.Bg5 O-O 6.e3 h6 7.Bh4 b6 8.cxd5 Nxd5 9.Bxe7 Qxe7 10.Nxd5 exd5 11.Rc1 Be6',
        { '4.d4': 'Now the game is a Queen’s Gambit Declined. Transpositions are normal in chess.' }),
      v('eng-kid', 'Against the King’s Indian', 'Zeno plays …g6 and …Bg7.',
        '1.c4 Nf6 2.Nc3 g6 3.e4 d6 4.d4 Bg7 5.Nf3 O-O 6.Be2 e5 7.O-O Nc6 8.d5 Ne7 9.Ne1 Nd7 10.Be3 f5',
        { '3.e4': 'With e4 and d4 you build a big centre against the fianchetto.', '8.d5': 'Lock the centre and play on the queenside.' }),
    ],
  },
  {
    id: 'kings-gambit',
    name: 'King’s Gambit',
    side: 'w',
    level: 3,
    tagline: 'Romantic, fast, and full of attacks',
    idea: 'You give up the f-pawn on move two to open the f-file and attack Black’s king. Risky, but it is chess at its most exciting.',
    plan: ['Offer the f-pawn to open lines', 'Develop quickly and castle', 'Attack before Black consolidates'],
    variations: [
      v('kg-kieseritzky', 'Kieseritzky Gambit', 'Zeno takes the pawn and defends it with …g5.',
        '1.e4 e5 2.f4 exf4 3.Nf3 g5 4.h4 g4 5.Ne5 Nf6 6.Bc4 d5 7.exd5 Bd6 8.d4 Nh5',
        { '2.f4': 'The King’s Gambit: a pawn for the initiative.', '4.h4': 'Break up the g5 pawn so your pieces get open lines.', '5.Ne5': 'Your knight is magnificent in the middle of the board.' }),
      v('kg-classical', 'Classical (3…Be7)', 'Zeno develops its bishop and uses the check on h4.',
        '1.e4 e5 2.f4 exf4 3.Nf3 Be7 4.Bc4 Bh4+ 5.Kf1 d6 6.d4 Nf6 7.Nc3',
        { '4.Bc4': 'Aim at f7 and invite …Bh4+.', '5.Kf1': 'Your king moves, but you lose the right to castle. The attack must be quick.' }, true),
      v('kg-declined', 'Declined (2…Bc5)', 'Zeno does not take the pawn and plays a sound alternative.',
        '1.e4 e5 2.f4 Bc5 3.Nf3 d6 4.c3 Nf6 5.d4 exd4 6.cxd4 Bb4+ 7.Nc3 Nxe4 8.Bd3 Bxc3+ 9.bxc3 f5',
        { '2...Bc5': 'Black declines. Develop sensibly and take space with d4.' }),
      v('kg-falkbeer', 'Falkbeer Counter-Gambit', 'Zeno hits back with …d5!',
        '1.e4 e5 2.f4 d5 3.exd5 exf4 4.Nf3 Nf6 5.Bc4 Nxd5 6.O-O Be7 7.Re1 O-O',
        { '2...d5': 'The Falkbeer: Black counter-attacks the centre straight away.' }, true),
    ],
  },
  // ═══ BLACK ═══════════════════════════════════════════════════════════════
  {
    id: 'sicilian',
    name: 'Sicilian Defence',
    side: 'b',
    level: 3,
    tagline: 'The fighting reply to 1.e4',
    idea: 'You answer 1.e4 with …c5. Instead of copying White you fight for the d4 square from the side. The positions are unbalanced and full of winning chances for both sides.',
    plan: ['Play …c5 and fight for the d4 square', 'Trade White’s centre pawn for your c-pawn', 'Develop with …Nf6, …d6 and castle'],
    variations: [
      v('sic-najdorf', 'Open Sicilian / Najdorf', 'Zeno opens the centre with d4 and Nxd4.',
        '1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Be3 e5 7.Nb3 Be6 8.f3 Be7 9.Qd2 O-O 10.O-O-O Nbd7',
        { '1...c5': 'The Sicilian: you fight for the centre with a side pawn.', '3...cxd4': 'You trade your c-pawn for White’s centre pawn: a good deal for you.', '5...a6': 'The Najdorf move: it stops Nb5 and prepares …e5 or …b5.', '6...e5': 'Kick the knight and take the centre.' }),
      v('sic-dragon', 'Dragon', 'Zeno plays the sharp Yugoslav Attack.',
        '1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 g6 6.Be3 Bg7 7.f3 O-O 8.Qd2 Nc6 9.Bc4 Bd7 10.O-O-O Rc8',
        { '5...g6': 'The Dragon: your bishop will breathe fire on the long diagonal.', '10...Rc8': 'Pressure on the c-file while White attacks on the kingside: a race!' }),
      v('sic-alapin', 'Alapin (c3)', 'Zeno avoids theory with a quiet c3.',
        '1.e4 c5 2.c3 Nf6 3.e5 Nd5 4.d4 cxd4 5.Nf3 Nc6 6.cxd4 d6 7.Bc4 Nb6 8.Bb3 dxe5 9.Nxe5 Nxe5 10.dxe5 Qxd1+ 11.Kxd1',
        { '2.c3': 'White prepares d4 to build a big centre.', '2...Nf6': 'Hit e4 at once and force White to decide.' }),
      v('sic-closed', 'Closed Sicilian', 'Zeno plays Nc3 and g3 and avoids opening the centre.',
        '1.e4 c5 2.Nc3 Nc6 3.g3 g6 4.Bg2 Bg7 5.d3 d6 6.f4 e6 7.Nf3 Nge7 8.O-O O-O',
        { '3.g3': 'White builds a fortress and plans f4 and an attack on the kingside.' }),
      v('sic-taimanov', 'Taimanov (…e6)', 'Zeno enters a flexible Open Sicilian with …e6.',
        '1.e4 c5 2.Nf3 e6 3.d4 cxd4 4.Nxd4 Nc6 5.Nc3 Qc7 6.Be3 a6 7.Be2 Nf6 8.O-O Be7 9.f4 d6 10.Kh1 O-O',
        { '2...e6': 'A flexible setup: you keep options for …d5 or …d6.', '5...Qc7': 'The queen supports …b5 and eyes the c-file.' }),
    ],
  },
  {
    id: 'french',
    name: 'French Defence',
    side: 'b',
    level: 2,
    tagline: 'Solid pawns, then a counter-attack',
    idea: 'You play …e6 and …d5 to build a sturdy pawn chain. White gets space; you get a rock-solid position and a counter-attack with …c5.',
    plan: ['Play …e6 and …d5', 'Attack White’s pawn chain with …c5', 'Free your light bishop when you can'],
    variations: [
      v('fr-advance', 'Advance Variation', 'Zeno pushes e5 to take space.',
        '1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.a3 Nh6 7.b4 cxd4 8.cxd4 Nf5 9.Bb2 Bd7',
        { '1...e6': 'The French: prepare …d5 with a solid pawn.', '3.e5': 'White gains space. You attack the base of the chain.', '3...c5': 'Hit d4: the key counter-attack in the French.', '5...Qb6': 'Double pressure on d4 and b2.' }),
      v('fr-exchange', 'Exchange Variation', 'Zeno trades on d5. A calm, symmetrical game follows.',
        '1.e4 e6 2.d4 d5 3.exd5 exd5 4.Nf3 Nf6 5.Bd3 Bd6 6.O-O O-O 7.Bg5 Bg4 8.Nbd2 Nbd7 9.c3 c6 10.Qc2 Qc7',
        { '3.exd5': 'The pawn structure becomes symmetrical. Solid but drawish.', '7...Bg4': 'Your bishop is finally free: copy White’s plan.' }),
      v('fr-winawer', 'Winawer (3.Nc3 Bb4)', 'Zeno takes the pin and the game turns sharp.',
        '1.e4 e6 2.d4 d5 3.Nc3 Bb4 4.e5 c5 5.a3 Bxc3+ 6.bxc3 Ne7 7.Qg4 Qc7 8.Qxg7 Rg8 9.Qxh7 cxd4 10.Ne2 Nbc6 11.f4 Bd7',
        { '3...Bb4': 'The Winawer: pin the knight and fight for e4.', '5...Bxc3+': 'You give up the bishop to damage White’s pawns.', '8.Qxg7': 'The “poisoned pawn”: wild positions with chances for both sides.' }, true),
      v('fr-classical', 'Classical (3.Nc3 Nf6)', 'Zeno pins the knight and presses on the centre.',
        '1.e4 e6 2.d4 d5 3.Nc3 Nf6 4.Bg5 Be7 5.e5 Nfd7 6.Bxe7 Qxe7 7.f4 O-O 8.Nf3 c5 9.Qd2 Nc6 10.O-O-O',
        { '4...Be7': 'Break the pin quietly.', '5.e5': 'Your knight must retreat: go to d7 and attack the chain.' }),
      v('fr-tarrasch', 'Tarrasch (3.Nd2)', 'Zeno avoids the pin with Nd2.',
        '1.e4 e6 2.d4 d5 3.Nd2 Nf6 4.e5 Nfd7 5.Bd3 c5 6.c3 Nc6 7.Ne2 cxd4 8.cxd4 f6 9.exf6 Nxf6 10.Nf3 Bd6 11.O-O O-O',
        { '3.Nd2': 'White keeps the c-pawn free to support d4.', '8...f6': 'Break the pawn chain from the head: …f6 is the key counter.' }),
    ],
  },
  {
    id: 'caro-kann',
    name: 'Caro-Kann Defence',
    side: 'b',
    level: 1,
    tagline: 'Rock-solid and easy to understand',
    idea: 'You play …c6 and …d5 to challenge the centre with no weaknesses and no early danger. Your light bishop gets out before the pawns lock it in.',
    plan: ['Play …c6 and …d5', 'Get the light bishop out before …e6', 'Develop calmly and castle'],
    variations: [
      v('ck-advance', 'Advance Variation', 'Zeno pushes e5 to gain space.',
        '1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nf3 e6 5.Be2 c5 6.Be3 cxd4 7.Nxd4 Ne7 8.Nd2 Nd7 9.N2b3 Ng6 10.g3',
        { '1...c6': 'The Caro-Kann: support d5 with a pawn and keep the bishop free.', '3...Bf5': 'The point of the Caro-Kann: the bishop is out BEFORE you play …e6.' }),
      v('ck-classical', 'Classical (4.Nxe4 Bf5)', 'Zeno takes on e4 and chases your bishop.',
        '1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5 5.Ng3 Bg6 6.h4 h6 7.Nf3 Nd7 8.h5 Bh7 9.Bd3 Bxd3 10.Qxd3 e6 11.Bf4 Ngf6 12.O-O-O Be7',
        { '3...dxe4': 'Take the pawn; you will give it back for a good structure.', '4...Bf5': 'Pin down e4 and develop your bishop with tempo.', '8.h5': 'White wins space by kicking your bishop: keep calm and retreat to h7.' }),
      v('ck-exchange', 'Exchange Variation', 'Zeno trades on d5 and plays a Panov-style setup.',
        '1.e4 c6 2.d4 d5 3.exd5 cxd5 4.c4 Nf6 5.Nc3 e6 6.Nf3 Be7 7.cxd5 Nxd5 8.Bd3 Nc6 9.O-O O-O 10.Re1 Bf6',
        { '3.exd5': 'White trades centre pawns. Recapture with the c-pawn: that is why …c6 was played.', '7...Nxd5': 'Your knight lands on the best central square.' }),
      v('ck-two-knights', 'Two Knights (2.Nc3)', 'Zeno develops its knights and aims for a quiet game.',
        '1.e4 c6 2.Nc3 d5 3.Nf3 Bg4 4.h3 Bxf3 5.Qxf3 e6 6.d3 Nf6 7.Be3 Nbd7 8.O-O-O Bb4',
        { '3...Bg4': 'Get the bishop out and pin the knight; trade it if White asks.' }),
    ],
  },
  {
    id: 'scandinavian',
    name: 'Scandinavian Defence',
    side: 'b',
    level: 1,
    tagline: 'Hit the centre on move one',
    idea: 'You take on e4 immediately with …d5. After exd5 Qxd5 your queen comes out early, so the lesson is tempo: develop with threats and never leave the queen hanging.',
    plan: ['Play …d5 and recapture with the queen or knight', 'Move the queen away from threats with tempo', 'Develop quickly and castle'],
    variations: [
      v('sc-qa5', 'Main line (…Qa5)', 'Zeno attacks the queen with Nc3 and you retreat to a5.',
        '1.e4 d5 2.exd5 Qxd5 3.Nc3 Qa5 4.d4 Nf6 5.Nf3 c6 6.Bc4 Bf5 7.Bd2 e6 8.Qe2 Bb4 9.O-O-O Nbd7 10.Ne5',
        { '1...d5': 'The Scandinavian: hit the centre straight away.', '3...Qa5': 'Retreat the queen to a safe square where it pins the c3 knight.', '6...Bf5': 'Develop the bishop outside the pawn chain.' }),
      v('sc-qd6', 'Qd6 line', 'Zeno plays the same moves but you retreat to d6.',
        '1.e4 d5 2.exd5 Qxd5 3.Nc3 Qd6 4.d4 Nf6 5.Nf3 a6 6.Be3 Bg4 7.h3 Bxf3 8.Qxf3 e6 9.O-O-O Nc6',
        { '3...Qd6': 'The queen goes to d6: a flexible retreat that keeps an eye on the kingside.' }),
      v('sc-modern', 'Modern (…Qd8)', 'Zeno hits the queen and you go all the way back.',
        '1.e4 d5 2.exd5 Qxd5 3.Nc3 Qd8 4.d4 Nf6 5.Nf3 Bf5 6.Bd3 Bxd3 7.Qxd3 e6 8.O-O Be7 9.Re1 O-O',
        { '3...Qd8': 'Safe and simple: the queen goes home and you have gained a developing move.' }),
      v('sc-nf6', 'Knight recapture (2…Nf6)', 'Zeno plays d4 and lets you take back with the knight.',
        '1.e4 d5 2.exd5 Nf6 3.d4 Nxd5 4.Nf3 g6 5.Be2 Bg7 6.O-O O-O 7.c4 Nb6 8.Nc3 Nc6 9.Be3 Bg4',
        { '2...Nf6': 'Recapture with a piece instead and keep your queen safe.' }),
    ],
  },
  {
    id: 'kings-indian',
    name: 'King’s Indian Defence',
    side: 'b',
    level: 3,
    tagline: 'Let White build, then strike',
    idea: 'You allow White a big centre, build a safe position with a fianchettoed bishop, then attack the centre and the king. Your g7 bishop becomes a monster.',
    plan: ['Fianchetto the bishop with …g6 and …Bg7', 'Castle early', 'Break with …e5 or …c5 at the right moment'],
    variations: [
      v('kid-classical', 'Classical', 'Zeno builds a big centre with e4 and Nf3.',
        '1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.Nf3 O-O 6.Be2 e5 7.O-O Nc6 8.d5 Ne7 9.Ne1 Nd7 10.Be3 f5 11.f3 f4 12.Bf2 g5',
        { '2...g6': 'The King’s Indian: you build a fortress and let White come to you.', '6...e5': 'Hit the centre. This is the key break in the King’s Indian.', '10...f5': 'The famous attacking plan: …f5, …f4, …g5 and a pawn storm against the king.' }),
      v('kid-fianchetto', 'Fianchetto', 'Zeno plays g3 and Bg2 for a quiet game.',
        '1.d4 Nf6 2.c4 g6 3.g3 Bg7 4.Bg2 O-O 5.Nc3 d6 6.Nf3 Nbd7 7.O-O e5 8.e4 c6 9.h3 Qb6 10.Re1 exd4 11.Nxd4 Re8',
        { '3.g3': 'White’s bishop will fight yours on the long diagonal.' }),
      v('kid-samisch', 'Sämisch', 'Zeno plays f3 and builds a strong, solid centre.',
        '1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.f3 O-O 6.Be3 e5 7.Nge2 c6 8.Qd2 Nbd7 9.O-O-O a6 10.Kb1 b5',
        { '5.f3': 'White supports e4 and prepares Be3, Qd2 and castling queenside.', '9...a6': 'Both sides castled on opposite wings: a race to attack. Open the b-file quickly.' }),
      v('kid-four-pawns', 'Four Pawns Attack', 'Zeno pushes four pawns in the centre.',
        '1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.f4 O-O 6.Nf3 c5 7.d5 e6 8.Be2 exd5 9.cxd5 Bg4 10.O-O Nbd7',
        { '5.f4': 'White grabs maximum space. You attack the centre with …c5 and …e6.' }, true),
    ],
  },
  {
    id: 'qgd-black',
    name: 'Queen’s Gambit Declined',
    side: 'b',
    level: 2,
    tagline: 'The most solid answer to 1.d4',
    idea: 'When White offers the c-pawn, you say no with …e6. Your centre stays rock-solid and you develop calmly. Good players have used it for over a hundred years.',
    plan: ['Defend d5 with …e6', 'Develop knights and bishop, castle', 'Free your position with …c5 or …dxc4 at the right time'],
    variations: [
      v('qgd-orthodox', 'Orthodox Defence', 'Zeno pins your knight and the classical battle begins.',
        '1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Bg5 Be7 5.e3 O-O 6.Nf3 h6 7.Bh4 b6 8.cxd5 Nxd5 9.Bxe7 Qxe7 10.Nxd5 exd5 11.Rc1 Be6 12.Qa4 c5 13.Qa3 Rc8 14.Bb5 a6 15.dxc5 bxc5 16.O-O Ra7',
        { '2...e6': 'Decline the gambit: keep d5 protected and the centre solid.', '6...h6': 'Ask the bishop what it wants: you will trade pieces and free your game.', '7...b6': 'The Tartakower: a famous way to free the position.', '9...Qxe7': 'Trade the bishops to ease the cramp in your position.' }),
      v('qgd-elephant', 'Elephant Trap', 'Zeno grabs a pawn on d5, and you win a piece!',
        '1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Bg5 Nbd7 5.cxd5 exd5 6.Nxd5 Nxd5 7.Bxd8 Bb4+ 8.Qd2 Bxd2+ 9.Kxd2 Kxd8',
        { '6.Nxd5': 'White takes the “free” pawn. This is the trap!', '6...Nxd5': 'Take the knight and let White take your queen.', '7...Bb4+': 'The zwischenzug (in-between move): check first, win the piece later!' }, true),
      v('qgd-exchange', 'Exchange Variation', 'Zeno trades on d5 and starts a minority attack.',
        '1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.cxd5 exd5 5.Bg5 Be7 6.e3 c6 7.Bd3 Nbd7 8.Qc2 O-O 9.Nge2 Re8 10.O-O Nf8',
        { '4.cxd5': 'White trades. The structure is clear: you should play on the kingside.', '10...Nf8': 'Your knight reroutes to e6 or g6 to defend and attack.' }),
      v('qgd-catalan', 'Catalan', 'Zeno fianchettoes the bishop and pressures the long diagonal.',
        '1.d4 Nf6 2.c4 e6 3.g3 d5 4.Bg2 Be7 5.Nf3 O-O 6.O-O dxc4 7.Qc2 a6 8.Qxc4 b5 9.Qc2 Bb7 10.Bd2 Be4',
        { '3.g3': 'The Catalan: White’s bishop on g2 bears down on your queenside.', '6...dxc4': 'Take the pawn; you will keep it with …a6 and …b5 only if White is careless.' }),
    ],
  },
  {
    id: 'petrov',
    name: 'Petrov’s Defence',
    side: 'b',
    level: 1,
    tagline: 'Mirror White and hit back at once',
    idea: 'Instead of defending e5 you counter-attack e4. The position is symmetrical, solid, and very hard for White to break. A favourite of players who hate losing.',
    plan: ['Play …Nf6 and attack e4', 'Take only when it is safe: use …d5 to free your game', 'Develop and castle'],
    variations: [
      v('pet-main', 'Main line (3.Nxe5)', 'Zeno takes e5 and you kick the knight.',
        '1.e4 e5 2.Nf3 Nf6 3.Nxe5 d6 4.Nf3 Nxe4 5.d4 d5 6.Bd3 Nc6 7.O-O Be7 8.c4 Nb4 9.Be2 O-O 10.Nc3 Bf5',
        { '3.Nxe5': 'Do NOT copy with …Nxe4? here: play …d6 to kick the knight first.', '4...Nxe4': 'Now you win the e4 pawn back with a balanced position.', '8...Nb4': 'Your knight jumps with tempo to harass the bishop.' }),
      v('pet-nc3', 'Three Knights (3.Nc3)', 'Zeno develops calmly and pins the knight.',
        '1.e4 e5 2.Nf3 Nf6 3.Nc3 Nc6 4.Bb5 Bb4 5.O-O O-O 6.d3 Bxc3 7.bxc3 d6 8.Bg5 Bg4 9.h3 h5',
        { '3.Nc3': 'White plays it safe. Develop with …Nc6 and mirror their moves.' }),
      v('pet-d4', 'Classical (3.d4)', 'Zeno attacks the centre at once.',
        '1.e4 e5 2.Nf3 Nf6 3.d4 Nxe4 4.Bd3 d5 5.Nxe5 Nd7 6.Nxd7 Bxd7 7.O-O Bd6 8.c4 c6 9.Nc3 Nxc3 10.bxc3 dxc4 11.Bxc4 O-O',
        { '4...d5': 'Hold the knight on e4 with a pawn; the centre is yours.', '6.Nxd7': 'Trade pieces to ease the pressure: the position stays solid.' }),
    ],
  },
];

export const COURSE_BY_ID: Record<string, Course> = Object.fromEntries(COURSES.map((c) => [c.id, c]));
export const VARIATION_COUNT = COURSES.reduce((n, c) => n + c.variations.length, 0);

/** Walks a variation and returns the FEN after each ply (index 0 = start). Throws on an illegal move. */
export function variationFens(moves: string[]): string[] {
  const g = new Chess();
  const out = [g.fen()];
  for (const san of moves) {
    g.move(san);
    out.push(g.fen());
  }
  return out;
}
