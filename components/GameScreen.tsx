import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import { ChessBoard } from './ChessBoard';
import { GameFrame } from './GameFrame';
import { PlayerBar } from './PlayerBar';
import { ConfirmDialog, GameResultScreen, type ResultOutcome } from './GameOverlays';
import { Icon } from './Icon';
import {
  type GameRow,
  type PresenceHandle,
  claimTimeout,
  fetchGame,
  getServerOffsetMs,
  isRetryableError,
  offerDraw,
  resignGame,
  respondDraw,
  subscribeToGame,
  submitMove,
  trackPresence,
  type SubmitMoveArgs,
} from '../lib/game';
import { useBackGuard } from '../lib/backGuard';
import { useKeepScreenAwake } from '../lib/keepAwake';
import { useWebTitleAlert } from '../lib/webTitle';
import { usePowerSaver } from '../lib/power';
import { useAppActive, useAppLifecycle } from '../lib/useAppState';
import { criticalThresholdMs, formatClock, lowThresholdMs, remainingMsFor } from '../lib/clock';
import { playLowTimeAlert, releaseLowTimeAlert } from '../lib/lowTimeAlert';
import type { ReplayTarget } from '../lib/history';
import { parseMoves } from '../lib/moves';
import { fetchProfile, type Profile } from '../lib/profile';
import { describeGame } from '../lib/timeControls';
import { Tap } from './Tap';
import { useMatchChat } from './chat/useMatchChat';
import { useMatchMedia } from './media/useMatchMedia';
import { makeStyles, useTheme } from '../lib/theme';

type Props = {
  onExit: () => void;
  selfName?: string;
  selfRating?: number;
  selfId?: string;
  selfAvatarColor?: string | null;
  gameId?: string;
  playerColor?: 'w' | 'b';
  /** Open the finished online game in the replay screen. */
  onReview?: (target: ReplayTarget) => void;
  /** Whether the backend is reachable (from the app's connectivity probe). */
  online?: boolean;
};

type Result = {
  outcome: ResultOutcome;
  reason: string;
  duration: string;
  moves: number;
};

type ConfirmKind = 'resign' | 'offerDraw' | 'incomingDraw' | null;

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function GameScreen({
  onExit,
  selfName = 'You',
  selfRating = 1200,
  selfId,
  selfAvatarColor,
  gameId,
  playerColor,
  onReview,
  online = true,
}: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const isOnline = !!gameId && !!playerColor;
  const selfInitial = selfName.trim().charAt(0).toUpperCase() || 'Y';

  // Local practice mode (no gameId - e.g. Quick Match placeholder).
  const [boardKey, setBoardKey] = useState(0);
  const [practiceMoveCount, setPracticeMoveCount] = useState(0);

  // Online mode.
  const [game, setGame] = useState<GameRow | null>(null);
  const [opponent, setOpponent] = useState<Profile | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const timeoutClaimedRef = useRef(false);
  const serverOffsetRef = useRef(0);
  const lowAlertedRef = useRef({ low: false, critical: false });
  const [soundOn, setSoundOn] = useState(true);
  // Every move of the game so far, parsed from the PGN stored on the game row.
  const moves = useMemo(() => parseMoves(game?.pgn), [game?.pgn]);

  const [confirming, setConfirming] = useState<ConfirmKind>(null);
  const [result, setResult] = useState<Result | null>(null);
  const startedAtRef = useRef(Date.now());

  const appActive = useAppActive();
  const powerSaver = usePowerSaver();
  const gameRef = useRef<GameRow | null>(null);
  gameRef.current = game;
  // Bumped when the app returns to the foreground: re-opens the realtime channels and re-fetches.
  const [syncKey, setSyncKey] = useState(0);
  const presenceRef = useRef<PresenceHandle | null>(null);
  const opponentSeenRef = useRef(false);
  const [opponentPresent, setOpponentPresent] = useState(true);
  const [opponentAway, setOpponentAway] = useState(false);

  // Live camera / voice bubble (separate module: lib/media + components/media). It never reads or changes game state;
  // it only gets told whether a real game is in progress, and hands back a header button and a panel to place.
  const media = useMatchMedia({
    gameId: isOnline ? gameId : undefined,
    live: isOnline && game?.status === 'active' && !result,
    online,
    appActive,
    powerSaver,
    opponentId: opponent?.id ?? null,
    opponentName: opponent?.username ?? 'Opponent',
    opponentInitial: (opponent?.username ?? 'Opponent').trim().charAt(0).toUpperCase() || 'O',
    opponentColor: opponent?.avatar_color,
    selfInitial,
    selfColor: selfAvatarColor,
  });

  // Reactions, quick phrases and (opt-in) typed chat (separate module: lib/chat + components/chat). Like the media
  // module it never reads or changes game state; it hands back pieces to place on the screen.
  const chat = useMatchChat({
    gameId: isOnline ? gameId : undefined,
    live: isOnline && game?.status === 'active' && !result,
    opponentId: opponent?.id ?? null,
    opponentName: opponent?.username ?? 'Opponent',
    moveCount: moves.length,
  });

  // --- Move delivery -------------------------------------------------------------------------
  // A move is applied on the board instantly, then sent to the server. If the connection drops
  // (or the response is lost) the move stays queued here and is re-sent with a back-off - when the
  // connection returns, the app comes back to the foreground, or the retry timer fires - until the
  // server either accepts it or clearly refuses it. The board never shows a move the server hasn't
  // heard about without telling the player.
  const pendingRef = useRef<{ gameId: string; baseMoveCount: number; args: SubmitMoveArgs; since: number } | null>(null);
  const sendingRef = useRef(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = useRef(0);
  const [pendingSlow, setPendingSlow] = useState(false);
  const pendingSlowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [boardReset, setBoardReset] = useState(0);
  const [moveNote, setMoveNote] = useState<string | null>(null);
  const moveNoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushPendingRef = useRef<() => void>(() => {});

  const clearPendingTimers = useCallback(() => {
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = null;
    if (pendingSlowTimerRef.current) clearTimeout(pendingSlowTimerRef.current);
    pendingSlowTimerRef.current = null;
  }, []);

  const flashMoveNote = useCallback((text: string) => {
    setMoveNote(text);
    if (moveNoteTimerRef.current) clearTimeout(moveNoteTimerRef.current);
    moveNoteTimerRef.current = setTimeout(() => setMoveNote(null), 6000);
  }, []);

  useEffect(
    () => () => {
      clearPendingTimers();
      if (moveNoteTimerRef.current) clearTimeout(moveNoteTimerRef.current);
    },
    [clearPendingTimers]
  );

  const flushPending = useCallback(async () => {
    const pending = pendingRef.current;
    if (!pending || sendingRef.current) return;
    sendingRef.current = true;
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = null;

    const done = (row: GameRow | null, note?: string, resetBoard = false) => {
      pendingRef.current = null;
      retryCountRef.current = 0;
      clearPendingTimers();
      setPendingSlow(false);
      if (row) setGame(row);
      if (resetBoard) setBoardReset((n) => n + 1);
      if (note) flashMoveNote(note);
    };
    const retryLater = () => {
      // Give up after a few minutes - by then the clock has long decided the game anyway.
      if (Date.now() - pending.since > 5 * 60 * 1000) {
        fetchGame(pending.gameId).then((g) => done(g, 'Your last move could not be sent.', true));
        return;
      }
      retryCountRef.current += 1;
      const delay = Math.min(8000, 1000 * 2 ** (retryCountRef.current - 1));
      retryTimerRef.current = setTimeout(() => flushPendingRef.current(), delay);
    };

    try {
      const updated = await submitMove(pending.gameId, pending.args);
      done(updated);
    } catch (err) {
      if (isRetryableError(err)) {
        retryLater();
      } else {
        // The server said no. Either our earlier attempt DID land (so the retry saw "not your
        // turn"), or it was refused for real (game over, flag fell, illegal). Ask the server.
        const g = await fetchGame(pending.gameId);
        if (!g) {
          retryLater();
        } else {
          // "Landed" = the server's game now begins with every move we sent (the opponent may
          // already have replied). Compare move lists, not raw PGN text (headers/result differ).
          const sent = parseMoves(pending.args.pgn);
          const theirs = parseMoves(g.pgn);
          const landed =
            g.move_count > pending.baseMoveCount &&
            theirs.length >= sent.length &&
            sent.every((m, i) => theirs[i]?.san === m.san);
          if (landed) done(g);
          else done(g, 'Your last move wasn’t accepted — the board was refreshed.', true);
        }
      }
    } finally {
      sendingRef.current = false;
    }
  }, [clearPendingTimers, flashMoveNote]);
  flushPendingRef.current = flushPending;

  // Connection is back -> send the queued move straight away.
  useEffect(() => {
    if (online && pendingRef.current) flushPendingRef.current();
  }, [online]);

  useEffect(() => {
    if (!isOnline || !gameId) return;
    let cancelled = false;
    fetchGame(gameId).then((g) => {
      if (!cancelled && g) setGame(g);
    });
    const unsubscribe = subscribeToGame(gameId, (g) => setGame(g));
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isOnline, gameId, syncKey]);

  // Drive the on-screen clocks. Clocks are shown to the second, so we re-render once per second -
  // aligned to the moment the running clock's displayed second changes - instead of many times a
  // second. It stops entirely while the app is in the background (the server keeps the real time).
  useEffect(() => {
    if (!isOnline || game?.status !== 'active' || !appActive) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const now = Date.now() + serverOffsetRef.current;
      setNowTick(now);
      const g = gameRef.current;
      if (!g || g.status !== 'active') return;
      const remaining = remainingMsFor(g.turn, g, now);
      const delay = remaining <= 0 ? 1000 : (remaining % 1000) + 25;
      timer = setTimeout(tick, Math.max(60, delay));
    };
    tick();
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [isOnline, game?.status, game?.turn, game?.turn_started_at, appActive]);

  // Safety net behind realtime: a slow re-fetch while the game is live, in case a push was dropped.
  useEffect(() => {
    if (!isOnline || !gameId || game?.status !== 'active' || !appActive) return;
    const timer = setInterval(
      () => {
        fetchGame(gameId).then((g) => {
          if (!g) return;
          setGame((prev) =>
            prev &&
            prev.updated_at === g.updated_at &&
            prev.status === g.status &&
            prev.move_count === g.move_count &&
            prev.draw_offered_by === g.draw_offered_by
              ? prev
              : g
          );
        });
      },
      powerSaver ? 30000 : 15000
    );
    return () => clearInterval(timer);
  }, [isOnline, gameId, game?.status, appActive, powerSaver]);

  // Returning from a phone call / another app / a locked screen: the server clock never stopped,
  // so re-open the realtime channels, re-fetch the game and re-measure the clock offset right away.
  useAppLifecycle(
    () => {
      if (!isOnline) return;
      setSyncKey((k) => k + 1);
      presenceRef.current?.setAway(false);
      if (pendingRef.current) flushPendingRef.current();
      getServerOffsetMs().then((offset) => {
        serverOffsetRef.current = offset;
        setNowTick(Date.now() + offset);
      });
    },
    () => {
      presenceRef.current?.setAway(true);
    }
  );

  // "Opponent is away" indicator via realtime presence (best-effort, no DB table).
  useEffect(() => {
    if (!isOnline || !gameId || !selfId) return;
    const handle = trackPresence(gameId, selfId, (present) => {
      if (present) opponentSeenRef.current = true;
      setOpponentPresent(present);
    });
    presenceRef.current = handle;
    return () => {
      presenceRef.current = null;
      handle.stop();
    };
  }, [isOnline, gameId, selfId, syncKey]);

  useEffect(() => {
    if (opponentPresent || !opponentSeenRef.current) {
      setOpponentAway(false);
      return;
    }
    const timer = setTimeout(() => setOpponentAway(true), 4000);
    return () => clearTimeout(timer);
  }, [opponentPresent]);

  // Screen stays on during a live timed game (released when it ends or the app goes to the background).
  useKeepScreenAwake(isOnline && game?.status === 'active' && appActive);

  // Browser tab title says "Your move" while this tab is in the background and it is my turn.
  useWebTitleAlert('move', isOnline && game?.status === 'active' && !result && game.turn === playerColor ? '● Your move' : null);

  // Back arrow / Android back button: leaving a running game means resigning it, so ask first.
  function requestLeave(): boolean {
    if (isOnline && game?.status === 'active' && !result) {
      setConfirming('resign');
      return true;
    }
    onExit();
    return true;
  }
  useBackGuard(requestLeave);

  // Free the audio player when the game screen goes away.
  useEffect(() => releaseLowTimeAlert, []);

  // Measure this device's clock offset from the server once, so "time since the server
  // started this turn" is computed against server time, not whatever this phone thinks it is.
  useEffect(() => {
    if (!isOnline) return;
    let cancelled = false;
    getServerOffsetMs().then((offset) => {
      if (cancelled) return;
      serverOffsetRef.current = offset;
      setNowTick(Date.now() + offset);
    });
    return () => {
      cancelled = true;
    };
  }, [isOnline, gameId]);

  useEffect(() => {
    if (!game) return;
    const opponentId = playerColor === 'w' ? game.black_id : game.white_id;
    if (!opponentId) return;
    let cancelled = false;
    fetchProfile(opponentId).then((p) => {
      if (!cancelled) setOpponent(p);
    });
    return () => {
      cancelled = true;
    };
  }, [game?.black_id, game?.white_id, playerColor]);

  // Opponent offered a draw -> prompt locally; clears itself when it's withdrawn/resolved.
  useEffect(() => {
    if (!isOnline || !game) return;
    if (game.draw_offered_by && game.draw_offered_by !== selfId) {
      setConfirming('incomingDraw');
    } else {
      setConfirming((current) => (current === 'incomingDraw' ? null : current));
    }
  }, [isOnline, game?.draw_offered_by, selfId]);

  // Either clock hitting zero -> ask the server to confirm and end the game by timeout.
  // The server independently re-verifies the claim, so it's safe for either player
  // (or both, racing) to call this.
  useEffect(() => {
    if (!isOnline || !game || !gameId || game.status !== 'active' || timeoutClaimedRef.current) return;
    const whiteMs = remainingMsFor('w', game, nowTick);
    const blackMs = remainingMsFor('b', game, nowTick);
    const flagged: 'w' | 'b' | null = whiteMs <= 0 ? 'w' : blackMs <= 0 ? 'b' : null;
    if (!flagged) return;
    timeoutClaimedRef.current = true;
    claimTimeout(gameId, flagged).catch((err) => {
      // Likely lost the race to the opponent's own claim (game already completed) - fine.
      timeoutClaimedRef.current = false;
      console.warn('Timeout claim failed:', err instanceof Error ? err.message : err);
    });
  }, [isOnline, game, gameId, nowTick]);

  // Low-time warning for MY clock only: a buzz + beep when it drops into the low zone, and again
  // in the critical zone. Re-arms if an increment lifts the clock back above a threshold.
  useEffect(() => {
    if (!isOnline || !game || !playerColor || game.status !== 'active') return;
    const ms = remainingMsFor(playerColor, game, nowTick);
    const lowMs = lowThresholdMs(game);
    const criticalMs = criticalThresholdMs(game);
    const alerted = lowAlertedRef.current;

    if (ms > lowMs) {
      alerted.low = false;
      alerted.critical = false;
      return;
    }
    if (ms > criticalMs) {
      alerted.critical = false;
      if (!alerted.low) {
        alerted.low = true;
        playLowTimeAlert(soundOn);
      }
      return;
    }
    if (!alerted.critical) {
      alerted.low = true;
      alerted.critical = true;
      playLowTimeAlert(soundOn);
    }
  }, [isOnline, game, playerColor, nowTick, soundOn]);

  // Game ended (checkmate / resignation / draw / timeout) -> show the result screen for both players.
  useEffect(() => {
    if (!isOnline || !game || result) return;
    if (game.status !== 'completed') return;

    const start = new Date(game.created_at).getTime();
    let outcome: ResultOutcome;
    let reason: string;
    if (game.result === 'draw') {
      outcome = 'draw';
      reason = game.end_reason === 'draw_agreed' ? 'Draw agreed' : 'Draw';
    } else {
      const iWon =
        (game.result === 'white' && playerColor === 'w') || (game.result === 'black' && playerColor === 'b');
      outcome = iWon ? 'won' : 'lost';
      reason =
        game.end_reason === 'checkmate'
          ? 'By checkmate'
          : game.end_reason === 'timeout'
            ? iWon
              ? 'Opponent ran out of time'
              : 'You ran out of time'
            : iWon
              ? 'Opponent resigned'
              : 'You resigned';
    }
    setResult({ outcome, reason, duration: formatDuration(Date.now() - start), moves: Math.ceil(game.move_count / 2) });
  }, [isOnline, game, playerColor, result]);

  function handleLocalMove(info: {
    fen: string;
    pgn: string;
    from: string;
    to: string;
    promotion?: 'q' | 'r' | 'b' | 'n';
    nextTurn: 'w' | 'b';
    moverColor: 'w' | 'b';
    isCheckmate: boolean;
    isDraw: boolean;
  }) {
    if (!isOnline || !gameId) return;
    const status = info.isCheckmate || info.isDraw ? 'completed' : 'active';
    const moveResult = info.isCheckmate ? (info.moverColor === 'w' ? 'white' : 'black') : info.isDraw ? 'draw' : null;
    const endReason = info.isCheckmate ? 'checkmate' : info.isDraw ? 'draw' : null;
    pendingRef.current = {
      gameId,
      baseMoveCount: gameRef.current?.move_count ?? 0,
      since: Date.now(),
      args: {
        fen: info.fen,
        pgn: info.pgn,
        nextTurn: info.nextTurn,
        status,
        result: moveResult,
        endReason,
        from: info.from,
        to: info.to,
        promotion: info.promotion,
        expectedMoveCount: gameRef.current?.move_count ?? 0,
      },
    };
    retryCountRef.current = 0;
    // Only mention "sending" if it takes noticeably long - normal moves land in a blink.
    if (pendingSlowTimerRef.current) clearTimeout(pendingSlowTimerRef.current);
    pendingSlowTimerRef.current = setTimeout(() => {
      if (pendingRef.current) setPendingSlow(true);
    }, 1500);
    flushPending();
  }

  function handleResignConfirm() {
    setConfirming(null);
    if (isOnline && gameId) {
      resignGame(gameId).catch((err) => console.warn('Resign failed:', err instanceof Error ? err.message : err));
    } else {
      setResult({
        outcome: 'lost',
        reason: 'You resigned',
        duration: formatDuration(Date.now() - startedAtRef.current),
        moves: practiceMoveCount,
      });
    }
  }

  function handleOfferDrawConfirm() {
    setConfirming(null);
    if (isOnline && gameId) {
      offerDraw(gameId).catch((err) => console.warn('Offer draw failed:', err instanceof Error ? err.message : err));
    } else {
      setResult({
        outcome: 'draw',
        reason: 'Draw agreed',
        duration: formatDuration(Date.now() - startedAtRef.current),
        moves: practiceMoveCount,
      });
    }
  }

  function handleIncomingDraw(accept: boolean) {
    setConfirming(null);
    if (gameId) {
      respondDraw(gameId, accept).catch((err) =>
        console.warn('Respond draw failed:', err instanceof Error ? err.message : err)
      );
    }
  }

  function handleRematch() {
    setResult(null);
    setPracticeMoveCount(0);
    startedAtRef.current = Date.now();
    setBoardKey((key) => key + 1);
  }

  /** The finished online game as the replay / highlight screens need it (null when it cannot be built). */
  function buildReplayTarget(): ReplayTarget | null {
    if (!game || !playerColor || !game.pgn) return null;
    const me = selfName || 'You';
    const opp = opponent?.username ?? 'Opponent';
    return {
      pgn: game.pgn,
      whiteName: playerColor === 'w' ? me : opp,
      blackName: playerColor === 'b' ? me : opp,
      whiteRating: playerColor === 'w' ? selfRating : opponent?.rating,
      blackRating: playerColor === 'b' ? selfRating : opponent?.rating,
      myColor: playerColor,
      result: game.result,
      summary: `${result?.outcome === 'won' ? 'Won' : result?.outcome === 'lost' ? 'Lost' : 'Draw'} · ${result?.reason ?? ''}`,
    };
  }

  function handleReview() {
    const target = buildReplayTarget();
    if (!onReview || !target) return;
    onReview(target);
  }

  if (result) {
    return (
      <GameResultScreen
        outcome={result.outcome}
        reason={result.reason}
        duration={result.duration}
        moves={result.moves}
        onRematch={isOnline ? onExit : handleRematch}
        onExit={onExit}
        rematchLabel={isOnline ? 'Back to Home' : 'Rematch'}
        onReview={isOnline && onReview && game && game.pgn ? handleReview : undefined}
        highlight={isOnline ? buildReplayTarget() : null}
      />
    );
  }

  if (isOnline && !game) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.accentText} size="large" />
      </View>
    );
  }

  const opponentName = isOnline ? opponent?.username ?? 'Opponent' : 'Alex Rivera';
  const opponentRating = isOnline ? opponent?.rating ?? '—' : 1300;
  const opponentInitial = opponentName.trim().charAt(0).toUpperCase() || 'O';
  const selfIsActiveTurn = isOnline ? game?.turn === playerColor : true;

  const opponentColor: 'w' | 'b' | null = isOnline ? (playerColor === 'w' ? 'b' : 'w') : null;
  const opponentClockMs = isOnline && game && opponentColor ? remainingMsFor(opponentColor, game, nowTick) : null;
  const selfClockMs = isOnline && game && playerColor ? remainingMsFor(playerColor, game, nowTick) : null;
  const lowMs = game ? lowThresholdMs(game) : 30000;
  const opponentClockLow = opponentClockMs !== null && opponentClockMs <= lowMs;
  const selfClockLow = selfClockMs !== null && selfClockMs <= lowMs;
  const timeControlLabel = isOnline && game ? describeGame(game) : '10 min';

  let statusNote: string | null = null;
  if (isOnline && game?.status === 'active') {
    if (moveNote) statusNote = moveNote;
    else if (pendingSlow)
      statusNote = online
        ? 'Sending your move… Your clock is still running.'
        : 'Move not sent yet — it will go out as soon as you’re back online. Your clock is still running.';
    else if (!online) statusNote = 'You’re offline — reconnecting. Your clock is still running.';
    else if (opponentAway) statusNote = `${opponentName} stepped away — their clock is still running.`;
  }

  const backButton = (
    <Tap onPress={requestLeave} hitSlop={12} style={styles.iconButton} accessibilityLabel="Back">
      <Icon name="chevronLeft" size={18} />
    </Tap>
  );
  const soundButton = isOnline ? (
    <Tap onPress={() => setSoundOn((on) => !on)} hitSlop={12} style={styles.iconButton} accessibilityLabel={soundOn ? 'Turn sound off' : 'Turn sound on'}>
      <Icon name={soundOn ? 'volumeOn' : 'volumeOff'} size={18} />
    </Tap>
  ) : (
    <View style={styles.iconButton} />
  );

  const header = (
    <View style={styles.headerWrap}>
      <View style={styles.topRow}>
        {media.headerButton ? (
          <View style={styles.sideSlot}>{backButton}</View>
        ) : (
          backButton
        )}
        <View style={styles.timeControlPill}>
          <Text style={styles.timeControl}>{timeControlLabel}</Text>
        </View>
        {media.headerButton ? (
          <View style={[styles.sideSlot, styles.sideSlotRight]}>
            {media.headerButton}
            {soundButton}
          </View>
        ) : (
          soundButton
        )}
      </View>
      {statusNote && (
        <View style={styles.notePill}>
          <View style={styles.noteDot} />
          <Text style={styles.noteText}>{statusNote}</Text>
        </View>
      )}
    </View>
  );

  const opponentBar = chat.wrapOpponentBar(
    <PlayerBar
      name={opponentName}
      initial={opponentInitial}
      avatarColor={isOnline ? opponent?.avatar_color : undefined}
      rating={opponentRating}
      clock={{
        text: isOnline ? (opponentClockMs !== null ? formatClock(opponentClockMs) : '--:--') : '10:00',
        active: !selfIsActiveTurn,
        low: opponentClockLow && !selfIsActiveTurn,
      }}
    />
  );

  const selfBar = chat.wrapSelfBar(
    <PlayerBar
      name={selfName}
      initial={selfInitial}
      avatarColor={selfAvatarColor}
      rating={selfRating}
      self
      clock={{
        text: isOnline ? (selfClockMs !== null ? formatClock(selfClockMs) : '--:--') : '9:44',
        active: selfIsActiveTurn,
        low: selfClockLow && selfIsActiveTurn,
      }}
    />
  );

  const actions = chat.wrapActions(
    <View style={styles.actionRow}>
      <Tap style={styles.action} onPress={() => setConfirming('resign')} hitSlop={8}>
        <View style={styles.actionIconBox}>
          <Icon name="flag" size={20} />
        </View>
        <Text style={styles.actionText}>Resign</Text>
      </Tap>
      <Tap style={styles.action} onPress={() => setConfirming('offerDraw')} hitSlop={8}>
        <View style={styles.actionIconBox}>
          <Icon name="draw" size={20} />
        </View>
        <Text style={styles.actionText}>Draw</Text>
      </Tap>
      {chat.actionButtons}
      <Tap style={styles.action} hitSlop={8}>
        <View style={[styles.actionIconBox, styles.actionDisabled]}>
          <Icon name="undo" size={20} />
        </View>
        <Text style={[styles.actionText, styles.actionDisabled]}>Undo</Text>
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
        extra={
          <>
            {chat.panel}
          </>
        }
        renderBoard={({ size, wide }) => (
          <ChessBoard
            key={isOnline ? gameId : boardKey}
            size={size}
            showStatus={!wide}
            fen={isOnline ? game?.fen : undefined}
            pgn={isOnline ? game?.pgn : undefined}
            orientation={isOnline ? playerColor : 'w'}
            playableColor={isOnline ? playerColor : 'both'}
            onMoveCountChange={isOnline ? undefined : setPracticeMoveCount}
            onLocalMove={isOnline ? handleLocalMove : undefined}
            resetKey={boardReset}
          />
        )}
      />

      {/* The floating voice & video window (every screen size) sits on top of the game. */}
      {media.overlay}

      {/* Phones / narrow windows: the chat sheet slides over the lower part of the game. */}
      {chat.overlay}

      <ConfirmDialog
        visible={confirming === 'resign'}
        icon="flag"
        iconColor={colors.dangerText}
        title="Resign the game?"
        message="This will count as a loss."
        cancelLabel="Keep Playing"
        confirmLabel="Resign"
        confirmColor={boardTheme.check}
        confirmTextColor="#FFFFFF"
        onCancel={() => setConfirming(null)}
        onConfirm={handleResignConfirm}
      />

      <ConfirmDialog
        visible={confirming === 'offerDraw'}
        icon="handshake"
        iconColor={colors.accentText}
        title="Offer a draw?"
        message="Your opponent will accept or decline."
        cancelLabel="Cancel"
        confirmLabel="Offer Draw"
        confirmColor={colors.accent}
        confirmTextColor={colors.onAccent}
        onCancel={() => setConfirming(null)}
        onConfirm={handleOfferDrawConfirm}
      />

      <ConfirmDialog
        visible={confirming === 'incomingDraw'}
        icon="handshake"
        iconColor={colors.accentText}
        title="Draw offered"
        message={`${opponentName} offered a draw.`}
        cancelLabel="Decline"
        confirmLabel="Accept"
        confirmColor={colors.accent}
        confirmTextColor={colors.onAccent}
        onCancel={() => handleIncomingDraw(false)}
        onConfirm={() => handleIncomingDraw(true)}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  container: { flex: 1 },
  headerWrap: { width: '100%' },
  notePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.gold(0.14),
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  noteDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  noteText: { color: colors.text, fontSize: 12, fontWeight: '600', flex: 1, lineHeight: 16 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 8,
  },
  sideSlot: { width: 76, flexDirection: 'row', alignItems: 'center' },
  sideSlotRight: { justifyContent: 'flex-end', gap: 8 },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeControlPill: {
    backgroundColor: colors.ink(0.08),
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  timeControl: { color: colors.inkText(0.85), fontSize: 13, fontWeight: '700' },
  playerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 10,
    marginVertical: 8,
    gap: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.ink(0.15),
  },
  avatarSelf: { backgroundColor: '#E8C77A' },
  avatarText: { color: colors.onAccent, fontWeight: '800', fontSize: 14 },
  playerInfo: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  playerName: { color: colors.text, fontSize: 15, fontWeight: '700' },
  playerRating: { color: colors.inkText(0.5), fontSize: 12 },
  clock: {
    backgroundColor: colors.ink(0.06),
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 7,
    minWidth: 62,
    alignItems: 'center',
  },
  clockActive: { backgroundColor: colors.accent },
  clockLow: { backgroundColor: boardTheme.check },
  clockText: { color: colors.text, fontWeight: '800', fontSize: 15 },
  clockTextActive: { color: colors.onAccent },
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
  actionDisabled: { opacity: 0.35 },
  actionText: { color: colors.text, fontSize: 12, fontWeight: '600' },
}));
