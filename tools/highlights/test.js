// Unit tests for the highlight logic: finding the moments of a game, the card drawing and the share text.
//   bash tools/highlights/build.sh && node tools/highlights/test.js
const assert = require('assert');
const D = require('./lib/detect');
const C = require('./lib/cardSvg');
const T = require('./lib/caption');
const { PIECE_SVG } = require('./lib/pieceSvg');
const E = require('./lib/engine');

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log('  ok  ' + name);
  } catch (e) {
    failures.push(name);
    console.log('FAIL  ' + name + '\n      ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n      ') : e));
  }
}
const kinds = (ms) => ms.map((m) => `${m.kind}@${m.ply}`);
const fenGame = (fen, moves) => `[SetUp "1"]\n[FEN "${fen}"]\n\n${moves}`;

const OPERA =
  '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0';

(async () => {
  // ---- finding moments ----------------------------------------------------------------------------------------------
  await test('Opera game: checkmate and the queen sacrifice that led to it; no fake "wins the queen / rook"', () => {
    const ms = D.detectMoments(OPERA);
    assert.deepStrictEqual(kinds(ms), ['checkmate@33', 'sacrifice@31']);
    assert.strictEqual(ms[0].headline, 'CHECKMATE!');
    assert.strictEqual(ms[0].detail, 'Move 17 · Rd8#');
    assert.strictEqual(ms[0].alert, 'mate');
    assert.strictEqual(ms[0].alertSquare, 'e8');
    assert.strictEqual(ms[1].headline, 'QUEEN SACRIFICE!');
    assert.strictEqual(ms[1].alert, 'check'); // Qb8+ gave check
    assert.strictEqual(ms[1].alertSquare, 'e8');
  });

  await test("Fool's mate: black mates on ply 4", () => {
    const ms = D.detectMoments('1. f3 e5 2. g4 Qh4#');
    assert.strictEqual(ms[0].kind, 'checkmate');
    assert.strictEqual(ms[0].ply, 4);
    assert.strictEqual(ms[0].color, 'b');
    assert.strictEqual(ms[0].alertSquare, 'e1');
    assert.strictEqual(ms[0].detail, 'Move 2 · Qh4#');
  });

  await test("Scholar's mate: a capture that mates is checkmate, not a sacrifice", () => {
    const ms = D.detectMoments('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0');
    assert.deepStrictEqual(kinds(ms), ['checkmate@7']);
  });

  await test('wins the queen for free', () => {
    const ms = D.detectMoments('1. e4 e5 2. Nf3 Qh4 3. Nxh4');
    assert.strictEqual(ms[0].kind, 'queen_win');
    assert.strictEqual(ms[0].ply, 5);
    assert.strictEqual(ms[0].headline, 'WINS THE QUEEN!');
    assert.strictEqual(ms[0].color, 'w');
  });

  await test('a queen trade is NOT "wins the queen"', () => {
    const ms = D.detectMoments(fenGame('3qk3/8/8/8/8/8/8/3QK3 w - - 0 1', '1. Qxd8+ Kxd8'));
    assert.ok(!ms.some((m) => m.kind === 'queen_win'), kinds(ms).join());
  });

  await test('a rook for free is "wins a rook"; a rook trade is not', () => {
    const free = D.detectMoments(fenGame('r3k3/8/8/8/8/8/8/R3K3 w - - 0 1', '1. Rxa8+ Kd7'));
    assert.strictEqual(free[0].kind, 'rook_win');
    const trade = D.detectMoments(fenGame('rr6/8/8/8/8/8/8/R3K2k w - - 0 1', '1. Rxa8 Rxa8'));
    assert.ok(!trade.some((m) => m.kind === 'rook_win'), kinds(trade).join());
  });

  await test('queen lost to nothing (a plain blunder) is not reported as a sacrifice', () => {
    const ms = D.detectMoments('1. e4 e5 2. Qh5 Nc6 3. Qxe5+ Nxe5');
    assert.ok(!ms.some((m) => m.kind === 'sacrifice'), kinds(ms).join());
  });

  await test('promotion to a queen and an underpromotion', () => {
    const q = D.detectMoments(fenGame('8/P6k/8/8/8/8/8/K7 w - - 0 1', '1. a8=Q Kg7'));
    assert.strictEqual(q[0].kind, 'promotion');
    assert.strictEqual(q[0].headline, 'PROMOTES TO A QUEEN!');
    const n = D.detectMoments(fenGame('8/P6k/8/8/8/8/8/K7 w - - 0 1', '1. a8=N Kg7'));
    assert.strictEqual(n[0].headline, 'UNDERPROMOTION!');
  });

  await test('stalemate', () => {
    const ms = D.detectMoments(fenGame('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', '1. Qf7 1/2-1/2'));
    assert.strictEqual(ms[0].kind, 'stalemate');
    assert.strictEqual(ms[0].headline, 'STALEMATE!');
  });

  await test('a short, quiet game still offers one card (final position)', () => {
    const ms = D.detectMoments('1. e4 e5 2. Nf3 Nc6 *');
    assert.deepStrictEqual(kinds(ms), ['final@4']);
    assert.strictEqual(ms[0].headline, 'FINAL POSITION');
  });

  await test('blank / broken PGN: nothing, and no throw', () => {
    for (const bad of ['', '   ', null, undefined, 'garbage in garbage out', '1. e9 e5']) {
      assert.deepStrictEqual(D.detectMoments(bad), []);
    }
    assert.strictEqual(D.positionMoment('', 3), null);
  });

  await test('positionMoment: the card for one move', () => {
    const m = D.positionMoment(OPERA, 20);
    assert.strictEqual(m.kind, 'position');
    assert.strictEqual(m.ply, 20);
    assert.strictEqual(m.headline, 'MOVE 10');
    assert.strictEqual(m.detail, 'Black plays cxb5');
    assert.ok(m.fen.split(' ')[0].split('/').length === 8);
    assert.strictEqual(D.positionMoment(OPERA, 99), null);
    assert.strictEqual(D.positionMoment(OPERA, 0), null);
  });

  await test('prioritizeFor: your own highlights come first, what the opponent did to you last', () => {
    const ms = D.detectMoments(OPERA);
    const asWhite = D.prioritizeFor(ms, 'w');
    assert.strictEqual(asWhite[0].kind, 'checkmate');
    const lost = D.prioritizeFor(
      [...ms, { ...ms[0], id: 'rook_win-26', kind: 'rook_win', ply: 26, color: 'b', score: 63 }],
      'w'
    );
    assert.strictEqual(lost[0].kind, 'checkmate');
    // As black the white mate is the opponent's: it drops below black's own rook win.
    const asBlack = D.prioritizeFor([...ms, { ...ms[0], id: 'rook_win-26', kind: 'rook_win', ply: 26, color: 'b', score: 63 }], 'b');
    assert.strictEqual(asBlack[0].kind, 'rook_win');
    assert.ok(asBlack.some((m) => m.kind === 'checkmate'), 'still available as a card');
  });

  await test('mergeMoments: one card per move, best wins, ranked', () => {
    const a = { id: 'x-5', kind: 'promotion', ply: 5, score: 45 };
    const b = { id: 'y-5', kind: 'swing', ply: 5, score: 70 };
    const c = { id: 'z-9', kind: 'final', ply: 9, score: 10 };
    const out = D.mergeMoments([a, c], [b]);
    assert.deepStrictEqual(out.map((m) => m.id), ['y-5', 'z-9']);
  });

  await test('random games: never throws, plies in range, moments consistent with the moves', () => {
    const { Chess } = require('chess.js');
    let seed = 12345;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    for (let g = 0; g < 60; g++) {
      const chess = new Chess();
      const n = 10 + Math.floor(rnd() * 90);
      for (let i = 0; i < n && !chess.isGameOver(); i++) {
        const mv = chess.moves();
        chess.move(mv[Math.floor(rnd() * mv.length)]);
      }
      const pgn = chess.pgn();
      const total = chess.history().length;
      const ms = D.detectMoments(pgn);
      if (total >= 1) assert.ok(ms.length >= 1);
      for (const m of ms) {
        assert.ok(m.ply >= 1 && m.ply <= total, 'ply range');
        assert.ok(m.fen && m.san && m.headline && m.detail);
        if (m.kind === 'checkmate') assert.ok(m.san.endsWith('#'));
        if (m.kind === 'queen_win' || m.kind === 'rook_win') assert.ok(m.san.includes('x'));
      }
      for (let i = 1; i < ms.length; i++) assert.ok(ms[i - 1].score >= ms[i].score);
    }
  });

  // ---- evaluation swings --------------------------------------------------------------------------------------------
  const plies = D.replay(OPERA);
  const flat = () => new Array(plies.length + 1).fill(0);

  await test('swingMoments: a big jump becomes a card, favouring the side that gained', () => {
    const ev = flat();
    for (let k = 14; k <= plies.length; k++) ev[k] = 450; // white +4.5 from ply 14 on
    const sw = D.swingMoments(plies, ev, { minPly: 8 });
    assert.strictEqual(sw.length, 1);
    assert.strictEqual(sw[0].ply, 14);
    assert.strictEqual(sw[0].favors, 'w');
    assert.strictEqual(sw[0].headline, 'BIG SWING!');
    assert.ok(sw[0].detail.includes('4.5 pawns for White'), sw[0].detail);
  });

  await test('swingMoments: the game flipping is a "turning point"; a mate swing says so', () => {
    const ev = flat();
    for (let k = 1; k < 14; k++) ev[k] = -300;
    for (let k = 14; k <= plies.length; k++) ev[k] = 300;
    const sw = D.swingMoments(plies, ev, { minPly: 8 });
    assert.strictEqual(sw[0].headline, 'TURNING POINT!');
    const ev2 = flat();
    for (let k = 20; k <= plies.length; k++) ev2[k] = 2990;
    assert.strictEqual(D.swingMoments(plies, ev2, { minPly: 8 })[0].headline, 'MATE IS COMING!');
  });

  await test('swingMoments: ignores small swings, decided games, noise that does not last, and the opening', () => {
    const small = flat();
    for (let k = 14; k <= plies.length; k++) small[k] = 200;
    assert.strictEqual(D.swingMoments(plies, small, { minPly: 8 }).length, 0);

    const decided = flat();
    for (let k = 1; k <= plies.length; k++) decided[k] = 1000 + (k >= 14 ? 600 : 0);
    assert.strictEqual(D.swingMoments(plies, decided, { minPly: 8 }).length, 0);

    const blip = flat();
    blip[14] = 600; // back to 0 the next move: search noise
    assert.strictEqual(D.swingMoments(plies, blip, { minPly: 8 }).length, 0);

    const opening = flat();
    for (let k = 4; k <= plies.length; k++) opening[k] = 600;
    assert.strictEqual(D.swingMoments(plies, opening, { minPly: 8 }).length, 0);
  });

  await test('swingMoments: at most two, never two for the same moment', () => {
    const ev = flat();
    for (let k = 10; k <= plies.length; k++) ev[k] = 400;
    for (let k = 11; k <= plies.length; k++) ev[k] = 800;
    for (let k = 20; k <= plies.length; k++) ev[k] = -200;
    for (let k = 26; k <= plies.length; k++) ev[k] = 500;
    const sw = D.swingMoments(plies, ev, { minPly: 8, maxSwings: 2 });
    assert.ok(sw.length <= 2);
    for (let i = 0; i < sw.length; i++) for (let j = i + 1; j < sw.length; j++) assert.ok(Math.abs(sw[i].ply - sw[j].ply) >= 4);
  });

  await test('clampScore mirrors the coach (mates far outside, faster mate bigger)', () => {
    assert.strictEqual(D.clampScore(100), 100);
    assert.strictEqual(D.clampScore(5000), 1500);
    assert.strictEqual(D.clampScore(-5000), -1500);
    assert.strictEqual(D.clampScore(E.MATE_SCORE - 1), 3000 - 1);
    assert.ok(D.clampScore(E.MATE_SCORE - 1) > D.clampScore(E.MATE_SCORE - 5));
    assert.strictEqual(D.clampScore(-E.MATE_SCORE + 2), -3000 + 1);
  });

  const analyse = async (fen) => {
    const r = E.analyseMoves({ fen }, { maxDepth: 3, timeMs: 40 });
    return r.length ? r[0].score : null;
  };

  await test('findSwings with the real engine: leaving the queen en prise is found', async () => {
    // Black's queen on d5 is attacked by the rook; 1...Ke7?? ignores it and 2.Rxd5 wins it.
    const pgn = fenGame('4k3/8/8/3q4/8/8/8/3RK3 b - - 0 1', '1... Ke7 2. Rxd5');
    const sw = await D.findSwings(pgn, analyse, { minPly: 1 });
    assert.strictEqual(sw.length >= 1, true, 'no swing found');
    assert.strictEqual(sw[0].ply, 1);
    assert.strictEqual(sw[0].favors, 'w');
    assert.strictEqual(sw[0].san, 'Ke7');
  });

  await test('findSwings: a quiet game has no swings', async () => {
    const pgn = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O';
    const sw = await D.findSwings(pgn, analyse, { minPly: 6, budgetMs: 4000 });
    assert.strictEqual(sw.length, 0, JSON.stringify(sw.map((m) => m.detail)));
  });

  await test('findSwings: respects the time budget, aborts cleanly, survives a failing analyser', async () => {
    let t = 0;
    let calls = 0;
    await D.findSwings(OPERA, async () => { calls++; t += 400; return 0; }, { now: () => t, budgetMs: 1000, minPly: 8 });
    assert.ok(calls <= 4, 'calls ' + calls);
    let abort = false;
    const r = await D.findSwings(OPERA, async () => { abort = true; return 0; }, { shouldAbort: () => abort });
    assert.deepStrictEqual(r, []);
    const r2 = await D.findSwings(OPERA, async () => { throw new Error('engine exploded'); }, {});
    assert.deepStrictEqual(r2, []);
    assert.deepStrictEqual(await D.findSwings('', analyse, {}), []);
  });

  // ---- the card -----------------------------------------------------------------------------------------------------
  const moment = D.detectMoments(OPERA)[0];
  const base = {
    fen: moment.fen, from: moment.from, to: moment.to, alertSquare: moment.alertSquare, alert: moment.alert,
    headline: moment.headline, detail: moment.detail, whiteName: 'Morphy', blackName: 'Duke', whiteRating: 1850, blackRating: 1720,
    result: 'white', orientation: 'w', format: 'post', linkText: 'play.chessverse.app',
  };

  await test('card: sizes, board squares and pieces', () => {
    const svg = C.buildCardSvg(base);
    assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
    assert.ok(svg.includes('width="1080" height="1350" viewBox="0 0 1080 1350"'));
    const story = C.buildCardSvg({ ...base, format: 'story' });
    assert.ok(story.includes('width="1080" height="1920"'));
    // 64 squares + highlights; one <g transform> per piece (the final position has 22 pieces after 17 moves).
    const pieces = (svg.match(/<g transform="translate\(/g) || []).length;
    const expected = base.fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length;
    assert.strictEqual(pieces, expected + 1); // + the knight in the Chessverse mark
    assert.ok(svg.includes('CHECKMATE!') && svg.includes('Move 17 · Rd8#') && svg.includes('Morphy') && svg.includes('play.chessverse.app'));
  });

  await test('card: well-formed XML with every tag closed (parsed by a strict XML reader in the browser tests too)', () => {
    const svg = C.buildCardSvg(base);
    const stack = [];
    for (const m of svg.matchAll(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g)) {
      const [, close, name, , self] = m;
      if (self) continue;
      if (close) assert.strictEqual(stack.pop(), name, 'mismatched </' + name + '>');
      else stack.push(name);
    }
    assert.strictEqual(stack.length, 0);
  });

  await test('card: hostile / odd names are escaped, cut at a whole character, never break the markup', () => {
    const evil = C.buildCardSvg({ ...base, whiteName: 'a&b<script>"x', blackName: 'A'.repeat(60) });
    assert.ok(!evil.includes('<script'));
    assert.ok(evil.includes('&lt;script&gt;'));
    assert.ok(evil.includes('&amp;'));
    assert.strictEqual(C.shortName('x'.repeat(30)).length, 18);
    assert.strictEqual(C.shortName('\u{1F600}'.repeat(30)), '\u{1F600}'.repeat(17) + '…'); // no half emoji
    assert.strictEqual(C.shortName(''), 'Player');
    assert.strictEqual(C.shortName('  \u0000‮  '), 'Player');
    assert.ok(!C.esc('a\u0001b‮c').match(/[\u0001‮]/));
  });

  await test('card: black at the bottom flips the board; a draw shows half points; no result shows none', () => {
    const w = C.buildCardSvg(base);
    const b = C.buildCardSvg({ ...base, orientation: 'b' });
    assert.notStrictEqual(w, b);
    assert.ok(b.indexOf('>h</text>') < b.indexOf('>a</text>'), 'files run h..a from the left when black is at the bottom');
    const draw = C.buildCardSvg({ ...base, result: 'draw' });
    assert.strictEqual((draw.match(/½/g) || []).length, 2);
    const none = C.buildCardSvg({ ...base, result: null });
    assert.ok(!none.includes('½'));
  });

  await test('card: a long headline shrinks; a bad FEN draws an empty board without throwing', () => {
    const long = C.buildCardSvg({ ...base, headline: 'PROMOTES TO A QUEEN WITH A CHECK AND MORE!' });
    const size = Number(long.match(/font-size="(\d+)" font-weight="900"/)[1]);
    assert.ok(size < 60, 'size ' + size);
    const bad = C.buildCardSvg({ ...base, fen: 'nonsense', from: 'z9', to: '', alertSquare: 'k0' });
    assert.ok(bad.startsWith('<svg'));
    assert.strictEqual((bad.match(/<g transform="translate\(/g) || []).length, 1); // only the brand mark: no pieces
  });

  await test('pieces: all 12 shapes exist and are plain SVG markup', () => {
    for (const k of ['wP', 'wN', 'wB', 'wR', 'wQ', 'wK', 'bP', 'bN', 'bB', 'bR', 'bQ', 'bK']) {
      assert.ok(PIECE_SVG[k] && PIECE_SVG[k].startsWith('<'), k);
      assert.ok(!/[{}]/.test(PIECE_SVG[k]) && !PIECE_SVG[k].includes('Path'), k + ' still has JSX');
    }
  });

  // ---- share text ---------------------------------------------------------------------------------------------------
  await test('caption / links', () => {
    assert.strictEqual(T.sentenceCase('CHECKMATE!'), 'Checkmate!');
    assert.strictEqual(T.sentenceCase('MOVE 17'), 'Move 17');
    assert.strictEqual(
      T.captionFor({ headline: 'CHECKMATE!', detail: 'Move 17 · Rd8#' }, 'https://x.test/?a=1'),
      'Checkmate! (Move 17 · Rd8#) Think you can beat me on Chessverse? https://x.test/?a=1'
    );
    assert.ok(!T.captionFor({ headline: 'CHECKMATE!', detail: '' }, null).includes('http'));
    const link = T.taggedLink('https://play.example.com', 'whatsapp');
    assert.strictEqual(link, 'https://play.example.com/?utm_source=share&utm_medium=whatsapp&utm_campaign=highlight');
    assert.ok(T.taggedLink('https://play.example.com/?join=ABC234', 'x').includes('join=ABC234'));
    assert.strictEqual(T.taggedLink(null, 'x'), null);
    assert.strictEqual(T.taggedLink('javascript:alert(1)', 'x'), null);
    assert.strictEqual(T.taggedLink('exp://192.168.1.5:8081', 'x'), null);
    assert.strictEqual(T.displayHost('https://www.play.example.com/path'), 'play.example.com');
    assert.strictEqual(T.displayHost('http://localhost:8081'), undefined);
    assert.strictEqual(T.displayHost('http://192.168.1.4:8081'), undefined);
    assert.strictEqual(T.displayHost(undefined), undefined);
  });

  await test('WhatsApp / X addresses are encoded, and X gets the link in its own parameter', () => {
    const m = { headline: 'CHECKMATE!', detail: 'Move 17 · Rd8#' };
    const wa = T.whatsappUrl(T.captionFor(m, 'https://a.test/?utm_source=share&x=1'));
    assert.ok(wa.startsWith('https://wa.me/?text='));
    assert.ok(!wa.slice(20).includes(' ') && !wa.includes('&x=1'), 'link ampersands are encoded');
    assert.strictEqual(decodeURIComponent(wa.split('text=')[1]), 'Checkmate! (Move 17 · Rd8#) Think you can beat me on Chessverse? https://a.test/?utm_source=share&x=1');
    const x = T.xUrl(m, 'https://a.test/?utm_source=share');
    assert.ok(x.startsWith('https://x.com/intent/tweet?text='));
    assert.ok(x.includes('&hashtags=chess') && x.includes('&url=https%3A%2F%2Fa.test%2F%3Futm_source%3Dshare'));
    assert.ok(!x.includes('beat%20me%20on%20Chessverse%3F%20https'), 'link not duplicated inside the text');
    assert.ok(!T.xUrl(m, null).includes('url='));
  });

  await test('file names are safe and descriptive', () => {
    assert.strictEqual(T.fileNameFor({ kind: 'checkmate', ply: 33 }, 'post'), 'chessverse-checkmate-move17-post.png');
  });

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) {
    console.log('Failed: ' + failures.join('; '));
    process.exit(1);
  }
})();
