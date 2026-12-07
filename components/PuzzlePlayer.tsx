import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Chess, type PieceSymbol } from 'chess.js';
import { useBackGuard } from '../lib/backGuard';

import { PIECE_NAME, sanOf } from '../lib/coach';
import { analyseMovesAsync, type EngineMove } from '../lib/engine';
import { markPuzzle } from '../lib/progress';
import { PACKS, THEMES, bestMove, judgeAttempt, pickDefence, type Puzzle, type Scorer } from '../lib/puzzles';
import { ChessBoard, type LocalMoveInfo } from './ChessBoard';
import { GameFrame } from './GameFrame';
import { Dots } from './LearnKit';
import { Icon } from './Icon';
import { PlayerBar } from './PlayerBar';
import { Tap } from './Tap';
import { ZenoSays } from './ZenoSays';
import { makeStyles } from '../lib/theme';

type Props = {
  puzzle: Puzzle;
  index: number;
  total: number;
  onExit: () => void;
  onNext: (() => void) | null;
};

type Status = 'play' | 'checking' | 'opponent' | 'solved' | 'failed' | 'solution';
type Say = { tone: 'plain' | 'good' | 'bad'; lines: string[] };

const sideName = (c: 'w' | 'b') => (c === 'w' ? 'White' : 'Black');

/** Plays one puzzle. Zeno's analysis judges every move, so any winning move is accepted. */
export function PuzzlePlayer({ puzzle, index, total, onExit, onNext }: Props) {
  const styles = useStyles();
  const startFen = puzzle.fen;
  const me = startFen.split(' ')[1] as 'w' | 'b';
  const opp = me === 'w' ? 'b' : 'w';
  const gameRef = useRef(new Chess(startFen));
  const [fen, setFen] = useState(startFen);
  const [status, setStatus] = useState<Status>('play');
  const [say, setSay] = useState<Say>({ tone: 'plain', lines: [puzzle.prompt] });
  const [hint, setHint] = useState<{ level: 0 | 1 | 2 | 3; squares: string[] }>({ level: 0, squares: [] });
  const [resetKey, setResetKey] = useState(0);
  const [misses, setMisses] = useState(0);
  const aliveRef = useRef(true);
  const movesMade = useRef(0);
  const hintsUsed = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pack = PACKS.find((p) => p.id === puzzle.pack);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      timers.current.forEach(clearTimeout);
    };
  }, []);

  const scorer: Scorer = (f, o) => analyseMovesAsync({ fen: f }, { ...o, shouldAbort: () => !aliveRef.current });
  const remaining = () => Math.max(1, puzzle.n - movesMade.current);

  function say_(tone: Say['tone'], ...lines: string[]) {
    setSay({ tone, lines });
  }

  function solved() {
    setStatus('solved');
    markPuzzle(puzzle.id, { solved: true, hints: hintsUsed.current });
    const theme = THEMES[puzzle.theme];
    say_('good', 'Solved!', puzzle.lesson, ...(theme ? [] : []));
  }

  function failed(reason: string) {
    setStatus('failed');
    markPuzzle(puzzle.id, { solved: false, hints: hintsUsed.current });
    say_('bad', reason);
  }

  function kingMovesNote(g: Chess): string | null {
    // After my move: how many legal moves does the opponent have? Teaches how stalemate happens.
    if (g.isGameOver()) return null;
    const n = g.moves().length;
    if (puzzle.goal !== 'drill' && puzzle.goal !== 'avoid') return null;
    if (g.isCheck()) return `${sideName(opp)} is in check and has ${n} legal ${n === 1 ? 'reply' : 'replies'}.`;
    if (n <= 2) return `Careful: ${sideName(opp)} has only ${n} legal ${n === 1 ? 'move' : 'moves'} left. If you take away the last one without giving check, it is stalemate (a draw)!`;
    return `${sideName(opp)} has ${n} legal moves left. Keep shrinking the space.`;
  }

  async function handleMove(info: LocalMoveInfo) {
    if (status !== 'play') return;
    const g = gameRef.current;
    const fenBefore = g.fen();
    const played = { from: info.from, to: info.to, promotion: info.promotion };
    setStatus('checking');
    say_('plain', 'Let me check that…');
    const res = await judgeAttempt(puzzle, fenBefore, played, remaining(), scorer);
    if (!aliveRef.current) return;

    if (!res.ok) {
      setResetKey((k) => k + 1);
      setMisses((n) => n + 1);
      if (res.stalemate && puzzle.goal !== 'stalemate') {
        failed(res.why);
        return;
      }
      setStatus('play');
      say_('bad', res.why || 'Not quite.', misses >= 1 ? 'Stuck? Try the Hint button, or watch the solution.' : 'Try again.');
      return;
    }

    g.move({ from: played.from, to: played.to, promotion: played.promotion as PieceSymbol | undefined });
    movesMade.current += 1;
    setFen(g.fen());
    setHint({ level: 0, squares: [] });

    if (g.isCheckmate()) {
      if (puzzle.goal === 'stalemate') return failed('That is checkmate for the other side?');
      return solved();
    }
    if (g.isStalemate()) {
      if (puzzle.goal === 'stalemate') {
        setStatus('solved');
        markPuzzle(puzzle.id, { solved: true, hints: hintsUsed.current });
        say_('good', 'Stalemate! The game is a draw.', puzzle.lesson);
        return;
      }
      return failed(`That is stalemate. ${opp === 'w' ? 'White' : 'Black'} is not in check but has no legal move, so the game is drawn.`);
    }
    if (g.isDraw()) return failed('That is a draw. Try again and keep the win.');
    if (puzzle.goal === 'win' && movesMade.current >= puzzle.n) return solved();
    if (puzzle.goal === 'drill' && movesMade.current >= puzzle.n) return failed(`Out of moves (${puzzle.n}). Try again: shrink the king’s space faster.`);

    // The opponent defends as well as it can.
    setStatus('opponent');
    const note = kingMovesNote(g);
    say_('good', 'Good move.', ...(note ? [note] : ['Now the opponent defends…']));
    const reply = await pickDefence(g.fen(), scorer);
    if (!aliveRef.current || !reply) return;
    const t = setTimeout(() => {
      if (!aliveRef.current) return;
      const san = sanOf(g.fen(), reply);
      g.move({ from: reply.from, to: reply.to, promotion: reply.promotion as PieceSymbol | undefined });
      setFen(g.fen());
      if (g.isCheckmate()) return failed(`${san} is checkmate. Try again.`);
      if (g.isStalemate() || g.isDraw()) {
        if (puzzle.goal === 'stalemate' && g.isStalemate()) {
          setStatus('solved');
          markPuzzle(puzzle.id, { solved: true, hints: hintsUsed.current });
          say_('good', 'Stalemate! The game is a draw.', puzzle.lesson);
          return;
        }
        return failed('The game ended in a draw. Try again.');
      }
      setStatus('play');
      say_('plain', `${opp === 'w' ? 'White' : 'Black'} plays ${san}. Your move.`, ...(puzzle.goal === 'mate' ? [`Mate in ${remaining()}.`] : []));
    }, 600);
    timers.current.push(t);
  }

  async function handleHint() {
    if (status !== 'play') return;
    const level = Math.min(3, hint.level + 1) as 1 | 2 | 3;
    hintsUsed.current = Math.max(hintsUsed.current, level);
    if (level === 1) {
      setHint({ level, squares: [] });
      say_('plain', `Hint: ${puzzle.hints[0]}`);
      return;
    }
    const f = gameRef.current.fen();
    const best: EngineMove | null = await bestMove(puzzle, f, remaining(), scorer);
    if (!aliveRef.current || !best || gameRef.current.fen() !== f) return;
    if (level === 2) {
      const piece = gameRef.current.get(best.from as never);
      setHint({ level, squares: [best.from] });
      say_('plain', `Hint: ${movesMade.current === 0 ? puzzle.hints[1] : `look at your ${piece ? PIECE_NAME[piece.type as PieceSymbol] : 'piece'} on ${best.from}.`}`);
    } else {
      setHint({ level, squares: [best.from, best.to] });
      say_('plain', `Hint: try ${sanOf(f, best)}.`);
    }
  }

  function reset() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    gameRef.current = new Chess(startFen);
    movesMade.current = 0;
    setFen(startFen);
    setStatus('play');
    setHint({ level: 0, squares: [] });
    setResetKey((k) => k + 1);
    say_('plain', puzzle.prompt);
  }

  function watchSolution() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    gameRef.current = new Chess(startFen);
    movesMade.current = 0;
    setFen(startFen);
    setResetKey((k) => k + 1);
    setStatus('solution');
    hintsUsed.current = 3;
    say_('plain', `Solution: ${puzzle.line.join(' ')}`);
    puzzle.line.forEach((san, i) => {
      const t = setTimeout(() => {
        if (!aliveRef.current) return;
        try {
          gameRef.current.move(san);
          setFen(gameRef.current.fen());
        } catch {
          // ignore: the line was verified offline
        }
        if (i === puzzle.line.length - 1) {
          markPuzzle(puzzle.id, { solved: false, hints: 3 });
          say_('plain', `Solution: ${puzzle.line.join(' ')}`, puzzle.lesson);
          setStatus('failed');
        }
      }, 1100 * (i + 1));
      timers.current.push(t);
    });
  }

  useBackGuard(() => {
    onExit();
    return true;
  });

  const myTurn = status === 'play';
  const header = (
    <View style={styles.topRow}>
      <Tap onPress={onExit} hitSlop={12} style={styles.iconButton} accessibilityLabel="Back">
        <Icon name="chevronLeft" size={18} />
      </Tap>
      <View style={styles.pill}>
        <Text style={styles.pillText} numberOfLines={1}>
          {pack?.name ?? 'Puzzle'} · {index + 1}/{total}
        </Text>
      </View>
      <View style={styles.iconButton}>
        <Dots n={puzzle.diff} />
      </View>
    </View>
  );

  const finished = status === 'solved' || status === 'failed';
  const actions = finished ? (
    <View style={styles.doneRow}>
      {status === 'solved' && onNext && (
        <Tap style={styles.primary} hoverStyle={styles.primaryHover} onPress={onNext}>
          <Text style={styles.primaryText}>Next puzzle</Text>
        </Tap>
      )}
      <Tap style={status === 'solved' && onNext ? styles.secondary : styles.primary} onPress={reset}>
        <Text style={status === 'solved' && onNext ? styles.secondaryText : styles.primaryText}>{status === 'solved' ? 'Play again' : 'Try again'}</Text>
      </Tap>
      {status === 'failed' && (
        <Tap style={styles.secondary} onPress={watchSolution}>
          <Text style={styles.secondaryText}>Show the solution</Text>
        </Tap>
      )}
      <Tap style={styles.secondary} onPress={onExit}>
        <Text style={styles.secondaryText}>Pack list</Text>
      </Tap>
    </View>
  ) : (
    <View style={styles.actionRow}>
      <Tap style={styles.action} onPress={handleHint} disabled={!myTurn} hitSlop={8}>
        <View style={[styles.actionIconBox, !myTurn && styles.disabled]}>
          <Icon name="bulb" size={20} />
        </View>
        <Text style={[styles.actionText, !myTurn && styles.disabled]}>Hint</Text>
      </Tap>
      <Tap style={styles.action} onPress={reset} disabled={status === 'checking' || status === 'solution'} hitSlop={8}>
        <View style={styles.actionIconBox}>
          <Icon name="undo" size={20} />
        </View>
        <Text style={styles.actionText}>Restart</Text>
      </Tap>
      <Tap style={styles.action} onPress={watchSolution} disabled={status === 'checking' || status === 'solution'} hitSlop={8}>
        <View style={styles.actionIconBox}>
          <Icon name="play" size={18} />
        </View>
        <Text style={styles.actionText}>Solution</Text>
      </Tap>
    </View>
  );

  return (
    <View style={styles.container}>
      <GameFrame
        header={header}
        opponentBar={<PlayerBar name={sideName(opp)} rating="opponent" initial={sideName(opp)[0]} />}
        selfBar={<PlayerBar name={`${sideName(me)} · you`} self initial={sideName(me)[0]} />}
        moves={[]}
        actions={actions}
        reserve={finished ? 170 : 125}
        extra={
          <ZenoSays tone={say.tone} minHeight={86}>
            {say.lines.map((l, i) => (
              <Text key={i} style={[styles.say, i === 0 && say.tone !== 'plain' && styles.sayStrong, i > 0 && styles.sayMore]}>
                {l}
              </Text>
            ))}
          </ZenoSays>
        }
        renderBoard={({ size }) => (
          <ChessBoard
            size={size}
            showStatus={false}
            fen={fen}
            orientation={me}
            playableColor={me}
            interactive={myTurn}
            onLocalMove={handleMove}
            hint={hint.squares.length ? hint.squares : null}
            resetKey={resetKey}
          />
        )}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  container: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginBottom: 8, gap: 8 },
  iconButton: { minWidth: 34, height: 34, borderRadius: 17, backgroundColor: colors.ink(0.08), alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  pill: { flex: 1, backgroundColor: colors.ink(0.08), borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, alignItems: 'center' },
  pillText: { color: colors.inkText(0.85), fontSize: 12.5, fontWeight: '700' },
  say: { color: colors.text, fontSize: 13, lineHeight: 18 },
  sayStrong: { fontWeight: '800' },
  sayMore: { opacity: 0.8 },
  actionRow: { flexDirection: 'row', justifyContent: 'space-around', width: '100%', marginTop: 10, paddingBottom: 8 },
  action: { alignItems: 'center', gap: 6 },
  actionIconBox: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.ink(0.08), alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.35 },
  actionText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  doneRow: { width: '100%', gap: 8, marginTop: 10, paddingBottom: 8 },
  primary: { backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  primaryHover: { backgroundColor: '#E5B352' },
  primaryText: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
  secondary: { borderWidth: 1.5, borderColor: colors.gold(0.55), borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  secondaryText: { color: colors.text, fontWeight: '800', fontSize: 13.5 },
}));
