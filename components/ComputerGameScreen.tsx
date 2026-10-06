import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Chess } from 'chess.js';
import { boardTheme } from '../constants/theme';
import { useBackGuard } from '../lib/backGuard';
import { LEVELS, chooseMoveAsync, type EngineLevel } from '../lib/engine';
import type { ReplayTarget } from '../lib/history';
import { clearInProgress, saveInProgress, saveLocalGame, type InProgressGame } from '../lib/localGames';
import { isPowerSaver } from '../lib/power';
import { useAppLifecycle } from '../lib/useAppState';
import { parseMoves } from '../lib/moves';
import { ChessBoard, type LocalMoveInfo } from './ChessBoard';
import { GameFrame } from './GameFrame';
import { ConfirmDialog, GameResultScreen, type ResultOutcome } from './GameOverlays';
import { Icon } from './Icon';
import { PlayerBar } from './PlayerBar';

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

  function computerMove() {
    const game = gameRef.current;
    if (game.isGameOver() || thinkingRef.current) return;
    thinkingRef.current = true;
    setThinking(true);
    const startedAt = Date.now();
    const snapshotFen = game.fen();
    const previousFens = game.history({ verbose: true }).map((m) => m.before);
    // Let the "thinking" state paint first, then search cooperatively (the UI stays responsive).
    setTimeout(async () => {
      if (!aliveRef.current) return;
      const move = await chooseMoveAsync(
        { fen: snapshotFen, previousFens },
        level,
        {
          // Low Power Mode / low battery: think for half as long.
          timeScale: isPowerSaver() ? 0.5 : 1,
          shouldAbort: () => !aliveRef.current || !!resultRef.current,
        }
      );
      const finishMove = () => {
        thinkingRef.current = false;
        if (!aliveRef.current || resultRef.current) return;
        if (move) {
          try {
            game.move({ from: move.from, to: move.to, promotion: move.promotion });
            setFen(game.fen());
            setPgn(game.pgn());
            persist();
          } catch (err) {
            console.warn('Engine produced an unplayable move:', err);
          }
        }
        setThinking(false);
        checkGameOver();
      };
      const wait = Math.max(0, MIN_THINK_MS - (Date.now() - startedAt));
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
    if (resultRef.current) onExit();
    else leave();
    return true;
  });

  function handleLocalMove(info: LocalMoveInfo) {
    const game = gameRef.current;
    try {
      game.loadPgn(info.pgn);
    } catch {
      game.load(info.fen);
    }
    setFen(game.fen());
    setPgn(game.pgn());
    persist();
    if (!checkGameOver()) computerMove();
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
    if (computerColor === 'w') computerMove();
  }

  function handleReview() {
    if (!result) return;
    const meName = playerName || 'You';
    const compName = `Computer (${cfg.label})`;
    onReview({
      pgn: result.pgn,
      whiteName: playerColor === 'w' ? meName : compName,
      blackName: playerColor === 'b' ? meName : compName,
      myColor: playerColor,
      result: result.outcome === 'draw' ? 'draw' : (result.outcome === 'won') === (playerColor === 'w') ? 'white' : 'black',
      summary: `${result.outcome === 'won' ? 'You won' : result.outcome === 'lost' ? 'You lost' : 'Draw'} · ${result.reason}`,
    });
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
        rematchLabel="Rematch"
      />
    );
  }

  const canUndo = !thinking && myTurn && moves.length - 2 >= (playerColor === 'b' ? 1 : 0);

  const header = (
    <View style={styles.topRow}>
      <Pressable onPress={leave} hitSlop={12} style={styles.iconButton}>
        <Icon name="chevronLeft" size={18} />
      </Pressable>
      <View style={styles.pill}>
        <Text style={styles.pillText}>vs Computer · {cfg.label}</Text>
      </View>
      <Pressable onPress={onNewGame} hitSlop={12} style={styles.iconButton}>
        <Icon name="sparkle" size={16} />
      </Pressable>
    </View>
  );

  const opponentBar = (
    <PlayerBar name="Computer" rating={cfg.label} initial="C" subtitle={thinking ? 'thinking…' : undefined} />
  );
  const selfBar = <PlayerBar name={playerName || 'You'} rating={playerRating} self />;

  const actions = (
    <View style={styles.actionRow}>
      <Pressable style={styles.action} onPress={() => setConfirmResign(true)} hitSlop={8}>
        <View style={styles.actionIconBox}>
          <Icon name="flag" size={20} />
        </View>
        <Text style={styles.actionText}>Resign</Text>
      </Pressable>
      <Pressable style={styles.action} onPress={handleUndo} disabled={!canUndo} hitSlop={8}>
        <View style={[styles.actionIconBox, !canUndo && styles.disabled]}>
          <Icon name="undo" size={20} />
        </View>
        <Text style={[styles.actionText, !canUndo && styles.disabled]}>Undo</Text>
      </Pressable>
      <Pressable style={styles.action} onPress={onNewGame} hitSlop={8}>
        <View style={styles.actionIconBox}>
          <Icon name="sparkle" size={18} />
        </View>
        <Text style={styles.actionText}>New game</Text>
      </Pressable>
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
        renderBoard={({ size, wide }) => (
          <ChessBoard
            key={boardKey}
            size={size}
            showStatus={!wide}
            fen={fen}
            pgn={pgn}
            orientation={playerColor}
            playableColor={playerColor}
            interactive={myTurn && !thinking}
            onLocalMove={handleLocalMove}
          />
        )}
      />

      <ConfirmDialog
        visible={confirmResign}
        icon="flag"
        iconColor={boardTheme.check}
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

const styles = StyleSheet.create({
  container: { flex: 1 },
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
    backgroundColor: 'rgba(240, 234, 214, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    backgroundColor: 'rgba(240, 234, 214, 0.08)',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  pillText: { color: boardTheme.light, fontSize: 13, fontWeight: '700', opacity: 0.85 },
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
    backgroundColor: 'rgba(240, 234, 214, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.35 },
  actionText: { color: boardTheme.light, fontSize: 12, fontWeight: '600' },
});
