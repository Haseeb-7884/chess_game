import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Chess } from 'chess.js';
import { boardTheme } from '../constants/theme';
import { useBackGuard } from '../lib/backGuard';
import { LEVELS, analyseMovesAsync, chooseMoveAsync, type EngineLevel, type EngineMove, type MoveScore } from '../lib/engine';
import { openingNameFor, pickBookMove } from '../lib/book';
import { coachReport, hintText, zenoMoveText } from '../lib/coach';
import { useCoachEnabled } from '../lib/coachPrefs';
import type { ReplayTarget } from '../lib/history';
import { clearInProgress, saveInProgress, saveLocalGame, type InProgressGame } from '../lib/localGames';
import { isPowerSaver } from '../lib/power';
import { useAppLifecycle } from '../lib/useAppState';
import { recordDiscovery } from '../lib/discoveries';
import { parseMoves } from '../lib/moves';
import { LESSONS_BY_ID, detectFormations, detectOpening, type Lesson } from '../lib/openings';
import { ChessBoard, type LocalMoveInfo } from './ChessBoard';
import { CoachCard, type Feedback } from './CoachCard';
import { ZenoAvatar } from './ZenoAvatar';
import { GameFrame } from './GameFrame';
import { DiscoveryBanner, type Discovery } from './DiscoveryBanner';
import { LessonView } from './LessonView';
import { ConfirmDialog, GameResultScreen, type ResultOutcome } from './GameOverlays';
import { Icon } from './Icon';
import { PlayerBar } from './PlayerBar';
import { Tap } from './Tap';
import { ENGINE_NAME } from '../lib/brand';
import { makeStyles, useTheme } from '../lib/theme';

type Props = {
  level: EngineLevel;
  playerColor: 'w' | 'b';
  playerName: string;
  playerRating?: number;
  onExit: () => void;
  onNewGame: () => void;
  onReview: (target: ReplayTarget) => void;
  /** Continue a saved, unfinished game instead of starting from the initial position. */
  resume?: InProgressGame | null;
  /** Called when the player leaves a game that is still in progress (it stays saved). */
  onLeave?: () => void;
};

type Result = { outcome: ResultOutcome; reason: string; pgn: string; moves: number; duration: string };

const MIN_THINK_MS = 350;

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(totalSeconds / 60)}:${(totalSeconds % 60).toString().padStart(2, '0')}`;
}

export function ComputerGameScreen({
  level,
  playerColor,
  playerName,
  playerRating,
  onExit,
  onNewGame,
  onReview,
  resume,
  onLeave,
}: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const computerColor = playerColor === 'w' ? 'b' : 'w';
  const cfg = LEVELS[level];

  // chess.js instance that is the source of truth for this game (the board mirrors it).
  const gameRef = useRef<Chess>(null as unknown as Chess);
  if (gameRef.current === null) {
    const initial = new Chess();
    if (resume?.pgn) {
      try {
        initial.loadPgn(resume.pgn);
      } catch {
        // A damaged save just starts a fresh game.
      }
    }
    gameRef.current = initial;
  }
  const [fen, setFen] = useState(gameRef.current.fen());
  const [pgn, setPgn] = useState(gameRef.current.history().length > 0 ? gameRef.current.pgn() : '');
  const [thinking, setThinking] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [confirmResign, setConfirmResign] = useState(false);
  const [boardKey, setBoardKey] = useState(0);
  // Zeno the coach: feedback on my last move, what Zeno played and why, and hints.
  const [coachOn, setCoachOn] = useCoachEnabled();
  const coachOnRef = useRef(coachOn);
  coachOnRef.current = coachOn;
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [zenoLine, setZenoLine] = useState<string | null>(null);
  const [hint, setHint] = useState<{ fen: string; level: 1 | 2; text: string; squares: string[] } | null>(null);
  const analysisRef = useRef<{ fen: string; promise: Promise<MoveScore[]> } | null>(null);
  const feedbackToken = useRef(0);
  // "Learn as you play": openings / formations recognised in this game.
  const [queue, setQueue] = useState<Discovery[]>([]);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const seenRef = useRef<Set<string>>(new Set());
  const seededRef = useRef(false);
  const lessonOpenRef = useRef(false);
  lessonOpenRef.current = lesson !== null;
  const startedAtRef = useRef(resume?.startedAt ?? Date.now());
  const aliveRef = useRef(true);
  const resultRef = useRef<Result | null>(null);
  const thinkingRef = useRef(false);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const moves = useMemo(() => parseMoves(pgn), [pgn]);

  // Spot openings and formations as the game goes on.
  useEffect(() => {
    const game = gameRef.current;
    if (!seededRef.current) {
      // A game that was resumed: note what is already on the board without announcing it again.
      seededRef.current = true;
      const replay = new Chess();
      for (const m of game.history()) {
        replay.move(m);
        const found = detectOpening(replay);
        if (found) seenRef.current.add(found.id);
      }
      detectFormations(game, playerColor).forEach((id) => seenRef.current.add(id));
      return;
    }
    if (game.history().length === 0 || resultRef.current) return;
    const hits: { lesson: Lesson; byYou: boolean }[] = [];
    const opening = detectOpening(game);
    if (opening && !seenRef.current.has(opening.id)) {
      seenRef.current.add(opening.id);
      hits.push({ lesson: opening, byYou: opening.side === playerColor });
    }
    for (const id of detectFormations(game, playerColor)) {
      if (seenRef.current.has(id)) continue;
      seenRef.current.add(id);
      const l = LESSONS_BY_ID[id];
      if (l) hits.push({ lesson: l, byYou: true });
    }
    for (const hit of hits) {
      recordDiscovery(hit.lesson.id).then((isNew) => {
        if (!aliveRef.current || hit.lesson.minor) return;
        const item: Discovery = { ...hit, isNew };
        setQueue((q) =>
          // A deeper variation of an opening replaces the opening banner that is still showing.
          q[0] && q[0].lesson.kind === 'opening' && item.lesson.kind === 'opening' ? [item, ...q.slice(1)] : [...q, item]
        );
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pgn]);
  const turn = fen.split(' ')[1] as 'w' | 'b';
  const myTurn = turn === playerColor;

  function finish(outcome: ResultOutcome, reason: string) {
    if (resultRef.current) return;
    const game = gameRef.current;
    const finalPgn = game.pgn();
    const r: Result = {
      outcome,
      reason,
      pgn: finalPgn,
      moves: Math.ceil(game.history().length / 2),
      duration: formatDuration(Date.now() - startedAtRef.current),
    };
    resultRef.current = r;
    setResult(r);
    clearInProgress();
    saveLocalGame({
      pgn: finalPgn,
      level,
      playerColor,
      result: outcome === 'draw' ? 'draw' : (outcome === 'won') === (playerColor === 'w') ? 'white' : 'black',
      reason,
      moves: r.moves,
    });
  }

  /** Looks at the position and ends the game if it is over. Returns true when it is. */
  function checkGameOver(): boolean {
    const game = gameRef.current;
    if (game.isCheckmate()) {
      // The side to move has been mated.
      const iWon = game.turn() !== playerColor;
      finish(iWon ? 'won' : 'lost', 'By checkmate');
      return true;
    }
    if (game.isStalemate()) return finish('draw', 'Stalemate'), true;
    if (game.isInsufficientMaterial()) return finish('draw', 'Insufficient material'), true;
    if (game.isThreefoldRepetition()) return finish('draw', 'Threefold repetition'), true;
    if (game.isDraw()) return finish('draw', 'Fifty-move rule'), true;
    return false;
  }

  /** While it is my turn, Zeno quietly works out the best move so feedback and hints are instant. */
  function startAnalysis() {
    const game = gameRef.current;
    if (!coachOnRef.current || game.isGameOver() || game.turn() !== playerColor) {
      analysisRef.current = null;
      return;
    }
    const fenNow = game.fen();
    const previousFens = game.history({ verbose: true }).map((m) => m.before);
    analysisRef.current = {
      fen: fenNow,
      promise: analyseMovesAsync(
        { fen: fenNow, previousFens },
        { maxDepth: 4, timeMs: isPowerSaver() ? 300 : 700, shouldAbort: () => !aliveRef.current }
      ),
    };
  }

  function computerMove() {
    const game = gameRef.current;
    if (game.isGameOver() || thinkingRef.current) return;
    thinkingRef.current = true;
    setThinking(true);
    const startedAt = Date.now();
    const snapshotFen = game.fen();
    const previousFens = game.history({ verbose: true }).map((m) => m.before);
    // Zeno plays real opening theory (a different line each game) before it starts calculating.
    const book = pickBookMove(game, level);
    // Let the "thinking" state paint first, then search cooperatively (the UI stays responsive).
    setTimeout(async () => {
      if (!aliveRef.current) return;
      let move: EngineMove | null = null;
      let bookName: string | null = null;
      if (book) {
        try {
          const m = new Chess(snapshotFen).move(book.san);
          move = { from: m.from, to: m.to, promotion: m.promotion as EngineMove['promotion'] };
          bookName = book.name;
        } catch {
          move = null;
        }
      }
      if (!move) {
        move = await chooseMoveAsync(
          { fen: snapshotFen, previousFens },
          level,
          {
            // Low Power Mode / low battery: think for half as long.
            timeScale: isPowerSaver() ? 0.5 : 1,
            shouldAbort: () => !aliveRef.current || !!resultRef.current,
          }
        );
      }
      const chosen = move;
      const finishMove = () => {
        thinkingRef.current = false;
        if (!aliveRef.current || resultRef.current) return;
        if (chosen) {
          try {
            game.move({ from: chosen.from, to: chosen.to, promotion: chosen.promotion });
            setFen(game.fen());
            setPgn(game.pgn());
            setZenoLine(zenoMoveText(snapshotFen, chosen, bookName));
            persist();
          } catch (err) {
            console.warn('Engine produced an unplayable move:', err);
          }
        }
        setThinking(false);
        if (!checkGameOver()) startAnalysis();
      };
      const minThink = book ? 450 + Math.random() * 450 : MIN_THINK_MS;
      const wait = Math.max(0, minThink - (Date.now() - startedAt));
      if (wait > 0) setTimeout(finishMove, wait);
      else finishMove();
    }, 60);
  }

  /** Saves the unfinished game so it survives calls, app switches and the OS closing the app. */
  function persist() {
    const game = gameRef.current;
    const count = game.history().length;
    if (resultRef.current || count === 0) {
      clearInProgress();
      return;
    }
    saveInProgress({
      pgn: game.pgn(),
      level,
      playerColor,
      startedAt: startedAtRef.current,
      moves: Math.ceil(count / 2),
    });
  }

  // The computer opens when it plays White.
  // (Also covers resuming a saved game where it was the computer's turn.)
  useEffect(() => {
    if (gameRef.current.turn() === computerColor && !gameRef.current.isGameOver()) computerMove();
    else startAnalysis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back from a phone call / another app: if the computer was mid-thought when the app was frozen,
  // make sure it still plays its move.
  useAppLifecycle(() => {
    const game = gameRef.current;
    if (resultRef.current || game.isGameOver()) return;
    if (game.turn() === computerColor && !thinkingRef.current) computerMove();
  });

  // Leaving mid-game keeps it saved - resume from Home.
  function leave() {
    persist();
    if (gameRef.current.history().length > 0 && !resultRef.current) onLeave?.();
    onExit();
  }
  useBackGuard(() => {
    if (lessonOpenRef.current) {
      setLesson(null);
      return true;
    }
    if (resultRef.current) onExit();
    else leave();
    return true;
  });

  function handleLocalMove(info: LocalMoveInfo) {
    const game = gameRef.current;
    const fenBefore = game.fen();
    const analysis = analysisRef.current;
    analysisRef.current = null;
    const bookName = openingNameFor(new Chess(fenBefore), info.san);
    try {
      game.loadPgn(info.pgn);
    } catch {
      game.load(info.fen);
    }
    setFen(game.fen());
    setPgn(game.pgn());
    persist();
    // Coaching: compare my move with the best one Zeno found while I was thinking.
    setHint(null);
    setFeedback(null);
    const token = ++feedbackToken.current;
    if (coachOnRef.current && analysis && analysis.fen === fenBefore) {
      analysis.promise
        .then((scores) =>
          coachReport(fenBefore, { from: info.from, to: info.to, promotion: info.promotion }, scores, {
            shouldAbort: () => !aliveRef.current,
            bookName,
          })
        )
        .then((report) => {
          if (report && aliveRef.current && token === feedbackToken.current) {
            setFeedback({ verdict: report.verdict, headline: report.headline, detail: report.detail });
          }
        })
        .catch(() => undefined);
    }
    if (!checkGameOver()) computerMove();
  }

  /** Asks Zeno for help: first which piece to look at, then the move itself. */
  async function handleHint() {
    if (thinking || resultRef.current || !myTurn) return;
    const fenNow = gameRef.current.fen();
    const nextLevel: 1 | 2 = hint && hint.fen === fenNow && hint.level === 1 ? 2 : 1;
    let scores: MoveScore[] = [];
    if (analysisRef.current?.fen === fenNow) scores = await analysisRef.current.promise;
    if (scores.length === 0) scores = await analyseMovesAsync({ fen: fenNow }, { maxDepth: 4, timeMs: 700 });
    if (!aliveRef.current || scores.length === 0 || gameRef.current.fen() !== fenNow) return;
    const best = scores[0].move;
    setHint({
      fen: fenNow,
      level: nextLevel,
      text: hintText(fenNow, best, nextLevel),
      squares: nextLevel === 1 ? [best.from] : [best.from, best.to],
    });
  }

  function handleUndo() {
    const game = gameRef.current;
    if (thinking || resultRef.current || !myTurn) return;
    const minLength = playerColor === 'b' ? 1 : 0;
    if (game.history().length - 2 < minLength) return;
    game.undo();
    game.undo();
    setFen(game.fen());
    setPgn(game.pgn());
    persist();
    feedbackToken.current++;
    setFeedback(null);
    setZenoLine(null);
    setHint(null);
    startAnalysis();
  }

  function handleResign() {
    setConfirmResign(false);
    finish('lost', 'You resigned');
  }

  function handleRematch() {
    gameRef.current = new Chess();
    resultRef.current = null;
    thinkingRef.current = false;
    startedAtRef.current = Date.now();
    setFen(gameRef.current.fen());
    setPgn('');
    setResult(null);
    setThinking(false);
    setBoardKey((k) => k + 1);
    seenRef.current = new Set();
    setQueue([]);
    feedbackToken.current++;
    setFeedback(null);
    setZenoLine(null);
    setHint(null);
    if (computerColor === 'w') computerMove();
    else startAnalysis();
  }

  /** The finished game as the replay / highlight screens need it. */
  function buildReplayTarget(): ReplayTarget | null {
    if (!result) return null;
    const meName = playerName || 'You';
    const compName = `${ENGINE_NAME} (${cfg.label})`;
    return {
      pgn: result.pgn,
      whiteName: playerColor === 'w' ? meName : compName,
      blackName: playerColor === 'b' ? meName : compName,
      myColor: playerColor,
      result: result.outcome === 'draw' ? 'draw' : (result.outcome === 'won') === (playerColor === 'w') ? 'white' : 'black',
      summary: `${result.outcome === 'won' ? 'You won' : result.outcome === 'lost' ? 'You lost' : 'Draw'} · ${result.reason}`,
    };
  }

  function handleReview() {
    const target = buildReplayTarget();
    if (target) onReview(target);
  }

  if (result) {
    return (
      <GameResultScreen
        outcome={result.outcome}
        reason={result.reason}
        duration={result.duration}
        moves={result.moves}
        onRematch={handleRematch}
        onExit={onExit}
        onReview={handleReview}
        highlight={buildReplayTarget()}
        rematchLabel="Rematch"
      />
    );
  }

  const canUndo = !thinking && myTurn && moves.length - 2 >= (playerColor === 'b' ? 1 : 0);

  const header = (
    <View style={styles.topRow}>
      <Tap onPress={leave} hitSlop={12} style={styles.iconButton} accessibilityLabel="Back">
        <Icon name="chevronLeft" size={18} />
      </Tap>
      <View style={styles.pill}>
        <Text style={styles.pillText}>{ENGINE_NAME} · {cfg.label}</Text>
      </View>
      <Tap onPress={onNewGame} hitSlop={12} style={styles.iconButton} accessibilityLabel="New game">
        <Icon name="sparkle" size={16} />
      </Tap>
    </View>
  );

  const opponentBar = (
    <PlayerBar name={ENGINE_NAME} rating={cfg.label} avatar={<ZenoAvatar size={34} />} subtitle={thinking ? 'thinking…' : undefined} />
  );
  const selfBar = <PlayerBar name={playerName || 'You'} rating={playerRating} self />;

  const actions = (
    <View style={styles.actionRow}>
      <Tap style={styles.action} onPress={() => setConfirmResign(true)} hitSlop={8}>
        <View style={styles.actionIconBox}>
          <Icon name="flag" size={20} />
        </View>
        <Text style={styles.actionText}>Resign</Text>
      </Tap>
      <Tap style={styles.action} onPress={handleUndo} disabled={!canUndo} hitSlop={8}>
        <View style={[styles.actionIconBox, !canUndo && styles.disabled]}>
          <Icon name="undo" size={20} />
        </View>
        <Text style={[styles.actionText, !canUndo && styles.disabled]}>Undo</Text>
      </Tap>
      <Tap style={styles.action} onPress={handleHint} disabled={thinking || !myTurn} hitSlop={8}>
        <View style={[styles.actionIconBox, (thinking || !myTurn) && styles.disabled]}>
          <Icon name="bulb" size={20} />
        </View>
        <Text style={[styles.actionText, (thinking || !myTurn) && styles.disabled]}>Hint</Text>
      </Tap>
      <Tap style={styles.action} onPress={onNewGame} hitSlop={8}>
        <View style={styles.actionIconBox}>
          <Icon name="sparkle" size={18} />
        </View>
        <Text style={styles.actionText}>New game</Text>
      </Tap>
    </View>
  );

  return (
    <View style={styles.container}>
      <GameFrame
        header={header}
        opponentBar={opponentBar}
        selfBar={selfBar}
        moves={moves}
        actions={actions}
        reserve={coachOn ? 120 : 30}
        extra={
          <CoachCard
            enabled={coachOn}
            onToggle={() => setCoachOn(!coachOn)}
            feedback={feedback}
            zenoLine={zenoLine}
            hint={hint && hint.fen === fen ? hint.text : null}
            onTakeBack={feedback && (feedback.verdict === 'mistake' || feedback.verdict === 'blunder') && canUndo ? handleUndo : null}
          />
        }
        renderBoard={({ size, wide }) => (
          <ChessBoard
            key={boardKey}
            size={size}
            showStatus={!wide && !coachOn}
            fen={fen}
            pgn={pgn}
            orientation={playerColor}
            playableColor={playerColor}
            interactive={myTurn && !thinking}
            hint={hint && hint.fen === fen ? hint.squares : null}
            onLocalMove={handleLocalMove}
          />
        )}
      />

      {queue[0] && !lesson && (
        <DiscoveryBanner
          item={queue[0]}
          onShow={() => {
            setLesson(queue[0].lesson);
            setQueue((q) => q.slice(1));
          }}
          onDismiss={() => setQueue((q) => q.slice(1))}
        />
      )}
      {lesson && (
        <View style={styles.lessonOverlay}>
          <LessonView lesson={lesson} onClose={() => setLesson(null)} />
        </View>
      )}

      <ConfirmDialog
        visible={confirmResign}
        icon="flag"
        iconColor={colors.dangerText}
        title="Resign the game?"
        message="This will count as a loss."
        cancelLabel="Keep Playing"
        confirmLabel="Resign"
        confirmColor={boardTheme.check}
        confirmTextColor="#FFFFFF"
        onCancel={() => setConfirmResign(false)}
        onConfirm={handleResign}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  container: { flex: 1 },
  lessonOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, zIndex: 40, paddingTop: 8 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 8,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    backgroundColor: colors.ink(0.08),
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  pillText: { color: colors.inkText(0.85), fontSize: 13, fontWeight: '700' },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginTop: 10,
    paddingBottom: 8,
  },
  action: { alignItems: 'center', gap: 6 },
  actionIconBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.35 },
  actionText: { color: colors.text, fontSize: 12, fontWeight: '600' },
}));
