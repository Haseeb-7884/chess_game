import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Chess } from 'chess.js';
import { explainMove, type Lesson } from '../lib/openings';
import { ChessBoard, type LocalMoveInfo } from './ChessBoard';
import { Icon } from './Icon';
import { Tap } from './Tap';
import { makeStyles } from '../lib/theme';
import { useUsableHeight } from '../lib/useLayout';

type Props = {
  lesson: Lesson;
  onClose: () => void;
};

const clean = (san: string) => san.replace(/[+#]/g, '');
const PIECE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/**
 * An interactive mini-lesson: WATCH the moves one by one with plain-English explanations, or
 * PRACTICE by playing the moves yourself (the app answers for the other side and hints if you slip).
 */
export function LessonView({ lesson, onClose }: Props) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const height = useUsableHeight();
  const size = Math.floor(Math.max(232, Math.min(width - 48, height - 400, 420)) / 8) * 8;

  // Pre-compute every position and explanation of the line.
  const steps = useMemo(() => {
    const game = new Chess();
    const fens = [game.fen()];
    const marks: ({ from: string; to: string } | null)[] = [null];
    const texts: string[] = [];
    lesson.moves.forEach((san, i) => {
      const text = lesson.notes?.[i] ?? explainMove(game, san);
      const m = game.move(san);
      fens.push(game.fen());
      marks.push({ from: m.from, to: m.to });
      texts.push(text);
    });
    return { fens, marks, texts };
  }, [lesson]);

  const total = lesson.moves.length;
  const [mode, setMode] = useState<'watch' | 'practice'>('watch');
  const [idx, setIdx] = useState(0); // number of plies shown
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [misses, setMisses] = useState(0);
  const [resetKey, setResetKey] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);
  useEffect(() => () => {
    alive.current = false;
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // Autoplay (watch mode).
  useEffect(() => {
    if (!playing || mode !== 'watch') return;
    if (idx >= total) {
      setPlaying(false);
      return;
    }
    timer.current = setTimeout(() => setIdx((i) => Math.min(total, i + 1)), 1700);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [playing, idx, mode, total]);

  const myParity = lesson.side === 'w' ? 0 : 1; // ply index parity of the learner's moves
  const myTurn = mode === 'practice' && idx < total && idx % 2 === myParity;
  const done = idx >= total;

  function switchMode(next: 'watch' | 'practice') {
    setMode(next);
    setPlaying(false);
    setMessage(null);
    setMisses(0);
    setResetKey((k) => k + 1);
    // Practice starts at the beginning (the app plays first if the learner is Black).
    if (next === 'practice') {
      setIdx(lesson.side === 'b' && total > 0 ? 1 : 0);
    } else {
      setIdx(0);
    }
  }

  function handlePracticeMove(info: LocalMoveInfo) {
    const expected = lesson.moves[idx];
    if (clean(info.san) === clean(expected)) {
      setMisses(0);
      setMessage(null);
      const next = idx + 1;
      setIdx(next);
      if (next < total) {
        // The app plays the other side's reply.
        timer.current = setTimeout(() => {
          if (alive.current) setIdx(next + 1);
        }, 650);
      }
    } else {
      const probe = new Chess(steps.fens[idx]);
      const book = probe.move(expected);
      const hint =
        misses === 0
          ? `Not the book move here. Hint: move your ${PIECE[book.piece]}.`
          : `The book move is ${expected} (${book.from} → ${book.to}).`;
      setMisses((n) => n + 1);
      setMessage(hint);
      setResetKey((k) => k + 1); // put the piece back
    }
  }

  const shownPly = idx - 1; // index of the move just played
  const moveText =
    shownPly >= 0 ? `${Math.floor(shownPly / 2) + 1}${shownPly % 2 === 0 ? '.' : '…'} ${lesson.moves[shownPly]}` : null;

  let caption: string;
  if (mode === 'practice') {
    if (message) caption = message;
    else if (done) caption = 'Well done! You played the whole line from memory.';
    else if (shownPly >= 0 && idx > 0) caption = `${steps.texts[shownPly]}`;
    else caption = `Your move: play the ${lesson.side === 'w' ? 'White' : 'Black'} side of the ${lesson.name}.`;
  } else if (idx === 0) {
    caption = lesson.idea;
  } else {
    caption = steps.texts[shownPly];
  }

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.family}>{lesson.family.toUpperCase()}</Text>
          <Text style={styles.title}>{lesson.name}</Text>
        </View>
        <Tap style={styles.closeButton} onPress={onClose} hitSlop={10} accessibilityLabel="Close lesson">
          <Icon name="close" size={18} />
        </Tap>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.tabs}>
          {(['watch', 'practice'] as const).map((m) => (
            <Tap
              key={m}
              style={[styles.tab, mode === m && styles.tabActive]}
              onPress={() => mode !== m && switchMode(m)}
              pressScale={0.97}
            >
              <Text style={[styles.tabText, mode === m && styles.tabTextActive]}>{m === 'watch' ? 'Watch' : 'Practice'}</Text>
            </Tap>
          ))}
        </View>

        <View style={styles.boardWrap}>
          <ChessBoard
            size={size}
            showStatus={false}
            fen={steps.fens[idx]}
            orientation={lesson.side}
            interactive={myTurn}
            playableColor={lesson.side}
            onLocalMove={handlePracticeMove}
            highlightMove={steps.marks[idx]}
            resetKey={resetKey}
            showCoordinates
          />
        </View>

        <View style={styles.caption}>
          {moveText && mode === 'watch' && <Text style={styles.moveText}>{moveText}</Text>}
          <Text style={[styles.captionText, message ? styles.captionWarn : null]}>{caption}</Text>
        </View>

        {mode === 'watch' ? (
          <View style={styles.controls}>
            <Tap style={styles.step} onPress={() => { setPlaying(false); setIdx(0); }} disabled={idx === 0} accessibilityLabel="Start">
              <Text style={styles.stepText}>«</Text>
            </Tap>
            <Tap style={styles.step} onPress={() => { setPlaying(false); setIdx((i) => Math.max(0, i - 1)); }} disabled={idx === 0} accessibilityLabel="Previous move">
              <Icon name="chevronLeft" size={20} />
            </Tap>
            <Tap
              style={[styles.step, styles.playStep]}
              onPress={() => {
                if (idx >= total) setIdx(0);
                setPlaying((p) => !p);
              }}
              accessibilityLabel={playing ? 'Pause' : 'Play'}
            >
              <Text style={styles.playText}>{playing ? 'Pause' : idx >= total ? 'Replay' : 'Play'}</Text>
            </Tap>
            <Tap style={styles.step} onPress={() => { setPlaying(false); setIdx((i) => Math.min(total, i + 1)); }} disabled={idx >= total} accessibilityLabel="Next move">
              <Icon name="chevronRight" size={20} />
            </Tap>
            <Tap style={styles.step} onPress={() => { setPlaying(false); setIdx(total); }} disabled={idx >= total} accessibilityLabel="End">
              <Text style={styles.stepText}>»</Text>
            </Tap>
          </View>
        ) : (
          <View style={styles.controls}>
            <Tap style={[styles.step, styles.restart]} onPress={() => switchMode('practice')}>
              <Text style={styles.playText}>Restart</Text>
            </Tap>
            <Tap style={[styles.step, styles.restart]} onPress={() => switchMode('watch')}>
              <Text style={styles.stepTextWide}>Watch again</Text>
            </Tap>
          </View>
        )}

        {(mode === 'watch' ? idx >= total || idx === 0 : done) && (
          <View style={styles.keyCard}>
            <Text style={styles.keyTitle}>KEY IDEAS</Text>
            {lesson.keyIdeas.map((k) => (
              <View key={k} style={styles.keyRow}>
                <View style={styles.keyDot} />
                <Text style={styles.keyText}>{k}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  root: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingTop: 8, paddingBottom: 10, gap: 12 },
  headerText: { flex: 1 },
  family: { color: colors.accentText, fontSize: 10, fontWeight: '800', letterSpacing: 1.6 },
  title: { color: colors.text, fontSize: 21, fontWeight: '800', marginTop: 2 },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { alignItems: 'center', paddingHorizontal: 24, paddingBottom: 28, gap: 14 },
  tabs: { flexDirection: 'row', backgroundColor: colors.ink(0.07), borderRadius: 999, padding: 3, alignSelf: 'stretch' },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 999 },
  tabActive: { backgroundColor: colors.accent },
  tabText: { color: colors.inkText(0.7), fontWeight: '800', fontSize: 13 },
  tabTextActive: { color: colors.onAccent, opacity: 1 },
  boardWrap: { alignItems: 'center' },
  caption: {
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 70,
    justifyContent: 'center',
    gap: 4,
  },
  moveText: { color: colors.accentText, fontWeight: '800', fontSize: 14 },
  captionText: { color: colors.inkText(0.92), fontSize: 14, lineHeight: 20 },
  captionWarn: { color: colors.dl('#FBBF24', '#B45309') },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  step: {
    minWidth: 46,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  stepText: { color: colors.text, fontSize: 20, fontWeight: '800' },
  stepTextWide: { color: colors.text, fontSize: 14, fontWeight: '800' },
  playStep: { backgroundColor: colors.accent, minWidth: 92 },
  restart: { backgroundColor: colors.gold(0.16), minWidth: 120 },
  playText: { color: colors.text, fontWeight: '800', fontSize: 14 },
  keyCard: {
    alignSelf: 'stretch',
    backgroundColor: colors.gold(0.08),
    borderWidth: 1,
    borderColor: colors.gold(0.3),
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  keyTitle: { color: colors.accentText, fontWeight: '800', fontSize: 11, letterSpacing: 1.6 },
  keyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  keyDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent, marginTop: 7 },
  keyText: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 20 },
}));
