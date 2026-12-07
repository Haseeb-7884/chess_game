import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useBackGuard } from '../lib/backGuard';
import { ENGINE_NAME } from '../lib/brand';
import { parseMoves } from '../lib/moves';
import { markLine, useProgress } from '../lib/progress';
import type { Course } from '../lib/repertoire';
import { applyMove, finishedVariation, hintFor, isFinished, isLearnersTurn, newSession, tryMove, zenoPick, type Session } from '../lib/trainer';
import { ChessBoard, type LocalMoveInfo } from './ChessBoard';
import { GameFrame } from './GameFrame';
import { Icon } from './Icon';
import { PlayerBar } from './PlayerBar';
import { Tap } from './Tap';
import { ZenoAvatar } from './ZenoAvatar';
import { ZenoSays } from './ZenoSays';
import { makeStyles } from '../lib/theme';

type Props = {
  course: Course;
  /** Study one specific line (Zeno plays exactly that), or null to let Zeno choose a reply at random. */
  focus: string | null;
  onExit: () => void;
  onChooseLine: () => void;
  /** Continue as a normal game from the position reached. */
  onPlayOn: (pgn: string, side: 'w' | 'b') => void;
};

type Say = { tone: 'plain' | 'good' | 'bad'; lines: string[]; alts?: string };

/**
 * One training session: you play your side of the opening, Zeno plays the other side with a reply
 * it picks at random (or the line you chose), and explains every move on the way.
 */
export function TrainerSession({ course, focus, onExit, onChooseLine, onPlayOn }: Props) {
  const styles = useStyles();
  const progress = useProgress();
  const sessionRef = useRef<Session>(null as unknown as Session);
  if (sessionRef.current === null) sessionRef.current = newSession(course, focus);
  const [fen, setFen] = useState(sessionRef.current.game.fen());
  const [pgn, setPgn] = useState('');
  const [say, setSay] = useState<Say>({ tone: 'plain', lines: [] });
  const [hint, setHint] = useState<{ level: 1 | 2; squares: string[] } | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [zenoBusy, setZenoBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; name: string; blurb: string } | null>(null);
  const aliveRef = useRef(true);
  const doneRef = useRef(new Set<string>(Object.keys(progress.lines)));
  doneRef.current = new Set(Object.keys(progress.lines));
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      timers.current.forEach(clearTimeout);
    };
  }, []);

  const sync = () => {
    const g = sessionRef.current.game;
    setFen(g.fen());
    setPgn(g.history().length ? g.pgn() : '');
  };

  function complete() {
    const v = finishedVariation(sessionRef.current);
    if (!v) return;
    markLine(v.id);
    setDone({ id: v.id, name: v.name, blurb: v.blurb });
    setSay({ tone: 'good', lines: [`That completes the ${v.name}!`, v.blurb] });
  }

  function zenoMove(first = false) {
    const s = sessionRef.current;
    if (isFinished(s)) {
      complete();
      return;
    }
    setZenoBusy(true);
    const t = setTimeout(() => {
      if (!aliveRef.current) return;
      const pick = zenoPick(s, doneRef.current);
      if (!pick) {
        setZenoBusy(false);
        return;
      }
      const a = applyMove(s, pick.san);
      sync();
      setHint(null);
      const lines = [`${ENGINE_NAME} plays ${a.san}. ${a.note}`];
      if (a.lineName) lines.push(`We are now in the ${a.lineName}.`);
      setSay({
        tone: 'plain',
        lines,
        alts: a.alternatives.length ? `Other replies I know here: ${a.alternatives.map((x) => `${x.san} (${x.label})`).join(', ')}.` : undefined,
      });
      setZenoBusy(false);
      if (isFinished(s)) complete();
    }, first ? 400 : 750);
    timers.current.push(t);
  }

  // Zeno opens when the learner plays Black.
  useEffect(() => {
    if (!isLearnersTurn(sessionRef.current)) zenoMove(true);
    else setSay({ tone: 'plain', lines: [course.side === 'w' ? 'You are White. Play the first move of the opening and I’ll answer.' : 'You are Black.'] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleMove(info: LocalMoveInfo) {
    const s = sessionRef.current;
    const r = tryMove(s, info.san);
    if (!r.ok) {
      setSay({ tone: 'bad', lines: [r.hint] });
      setResetKey((k) => k + 1); // put the piece back
      if (r.reveal) {
        const h = hintFor(s, 2);
        if (h) setHint({ level: 2, squares: h.squares });
      }
      return;
    }
    sync();
    setHint(null);
    const a = r.applied;
    setSay({ tone: 'good', lines: [`Yes! ${a.san}. ${a.note}`] });
    if (isFinished(s)) complete();
    else zenoMove();
  }

  function handleHint() {
    const s = sessionRef.current;
    if (!isLearnersTurn(s) || isFinished(s) || zenoBusy) return;
    const level: 1 | 2 = hint?.level === 1 ? 2 : 1;
    const h = hintFor(s, level);
    if (!h) return;
    setHint({ level, squares: h.squares });
    setSay({ tone: 'plain', lines: [h.text] });
  }

  function restart(nextFocus: string | null) {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    sessionRef.current = newSession(course, nextFocus);
    setDone(null);
    setHint(null);
    setZenoBusy(false);
    setResetKey((k) => k + 1);
    sync();
    if (!isLearnersTurn(sessionRef.current)) zenoMove(true);
    else setSay({ tone: 'plain', lines: ['New line. Your move!'] });
  }

  useBackGuard(() => {
    onExit();
    return true;
  });

  const moves = useMemo(() => parseMoves(pgn), [pgn]);
  const myTurn = isLearnersTurn(sessionRef.current) && !done && !zenoBusy;
  const learned = course.variations.filter((v) => progress.lines[v.id]).length;

  const header = (
    <View style={styles.topRow}>
      <Tap onPress={onExit} hitSlop={12} style={styles.iconButton} accessibilityLabel="Back">
        <Icon name="chevronLeft" size={18} />
      </Tap>
      <View style={styles.pill}>
        <Text style={styles.pillText} numberOfLines={1}>
          {course.name} · {focus ? course.variations.find((v) => v.id === focus)?.name : 'surprise me'}
        </Text>
      </View>
      <View style={styles.iconButton}>
        <Text style={styles.count}>
          {learned}/{course.variations.length}
        </Text>
      </View>
    </View>
  );

  const actions = done ? (
    <View style={styles.doneRow}>
      <Tap style={styles.primary} hoverStyle={styles.primaryHover} onPress={() => restart(null)}>
        <Text style={styles.primaryText}>Next line</Text>
      </Tap>
      <Tap style={styles.secondary} onPress={onChooseLine}>
        <Text style={styles.secondaryText}>Choose a line</Text>
      </Tap>
      <Tap style={styles.secondary} onPress={() => onPlayOn(sessionRef.current.game.pgn(), course.side)}>
        <Text style={styles.secondaryText}>Play on vs {ENGINE_NAME}</Text>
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
      <Tap style={styles.action} onPress={() => restart(focus)} hitSlop={8}>
        <View style={styles.actionIconBox}>
          <Icon name="undo" size={20} />
        </View>
        <Text style={styles.actionText}>Restart</Text>
      </Tap>
      <Tap style={styles.action} onPress={onChooseLine} hitSlop={8}>
        <View style={styles.actionIconBox}>
          <Icon name="book" size={20} />
        </View>
        <Text style={styles.actionText}>Lines</Text>
      </Tap>
    </View>
  );

  return (
    <View style={styles.container}>
      <GameFrame
        header={header}
        opponentBar={<PlayerBar name={ENGINE_NAME} rating="your coach" avatar={<ZenoAvatar size={34} />} subtitle={zenoBusy ? 'choosing a reply…' : undefined} />}
        selfBar={<PlayerBar name="You" self />}
        moves={moves}
        actions={actions}
        reserve={done ? 150 : 135}
        extra={
          <ZenoSays tone={say.tone} minHeight={96}>
            {say.lines.map((l, i) => (
              <Text key={i} style={[styles.say, i > 0 && styles.sayMore]}>
                {l}
              </Text>
            ))}
            {say.alts && <Text style={styles.alts}>{say.alts}</Text>}
          </ZenoSays>
        }
        renderBoard={({ size }) => (
          <ChessBoard
            size={size}
            showStatus={false}
            fen={fen}
            pgn={pgn}
            orientation={course.side}
            playableColor={course.side}
            interactive={myTurn}
            onLocalMove={handleMove}
            hint={hint?.squares ?? null}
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
  iconButton: { minWidth: 34, height: 34, borderRadius: 17, backgroundColor: colors.ink(0.08), alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  count: { color: colors.inkText(0.8), fontSize: 11, fontWeight: '800' },
  pill: { flex: 1, backgroundColor: colors.ink(0.08), borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, alignItems: 'center' },
  pillText: { color: colors.inkText(0.85), fontSize: 12.5, fontWeight: '700' },
  say: { color: colors.text, fontSize: 13, lineHeight: 18 },
  sayMore: { opacity: 0.75 },
  alts: { color: colors.accentText, fontSize: 12, lineHeight: 16, marginTop: 2 },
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
