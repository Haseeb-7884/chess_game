import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { BOARD_SIZE, FILES, RANKS } from '../constants/board';
import { ChessSquare } from './ChessSquare';
import { PieceGlyph } from './PieceGlyph';
import { useBoardStyle } from '../lib/boardStyle';
import { makeStyles } from '../lib/theme';

type DragState = { square: Square; type: PieceSymbol; color: Color } | null;

export type LocalMoveInfo = {
  fen: string;
  /** The FULL game PGN so far (every move, not just the latest). */
  pgn: string;
  san: string;
  from: string;
  to: string;
  nextTurn: 'w' | 'b';
  moverColor: 'w' | 'b';
  isCheckmate: boolean;
  isStalemate: boolean;
  isDraw: boolean;
  /** Set when the move was a pawn promotion (the piece the pawn became). */
  promotion?: 'q' | 'r' | 'b' | 'n';
};

type Props = {
  onMoveCountChange?: (count: number) => void;
  /** Controlled FEN - when set, the board mirrors this on every change (online / computer / replay). */
  fen?: string;
  /** Controlled full PGN. Preferred over the FEN for syncing so the move history is never lost. */
  pgn?: string;
  /** Fires after a legal local move; used to submit it to Supabase / feed the engine. */
  onLocalMove?: (info: LocalMoveInfo) => void;
  /** Restrict which color the LOCAL player may move. Defaults to 'both' (practice mode). */
  playableColor?: 'w' | 'b' | 'both';
  /** Which side sits at the bottom of the board. */
  orientation?: 'w' | 'b';
  /** Board width/height in px. Defaults to the phone-sized board. */
  size?: number;
  /** false = view-only (replay, previews, "engine is thinking"). */
  interactive?: boolean;
  showStatus?: boolean;
  showCoordinates?: boolean;
  /** Overrides the last-move highlight (replay). */
  highlightMove?: { from: string; to: string } | null;
  /** Squares to light up green (a hint from the coach). */
  hint?: string[] | null;
  /** Bump to force the board to reload the controlled position (e.g. after a move was rejected). */
  resetKey?: number;
};

function findKingSquare(chess: Chess, color: 'w' | 'b'): Square | null {
  const board = chess.board();
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const piece = board[row][col];
      if (piece && piece.type === 'k' && piece.color === color) {
        return (FILES[col] + RANKS[row]) as Square;
      }
    }
  }
  return null;
}

function describeStatus(chess: Chess): string {
  if (chess.isCheckmate()) {
    return `Checkmate - ${chess.turn() === 'w' ? 'Black' : 'White'} wins`;
  }
  if (chess.isStalemate()) return 'Stalemate - draw';
  if (chess.isDraw()) return 'Draw';
  if (chess.isCheck()) return `${chess.turn() === 'w' ? 'White' : 'Black'} is in check`;
  return `${chess.turn() === 'w' ? 'White' : 'Black'} to move`;
}

function loadInto(chess: Chess, fen?: string, pgn?: string): void {
  if (pgn) {
    try {
      chess.loadPgn(pgn);
      if (!fen || chess.fen() === fen) return;
    } catch {
      // fall through to the FEN
    }
  }
  if (fen) chess.load(fen);
  else chess.reset();
}

function lastMoveOf(chess: Chess): { from: Square; to: Square } | null {
  const history = chess.history({ verbose: true });
  const last = history[history.length - 1];
  return last ? { from: last.from as Square, to: last.to as Square } : null;
}

function ChessBoardView({
  onMoveCountChange,
  fen: controlledFen,
  pgn: controlledPgn,
  onLocalMove,
  playableColor = 'both',
  orientation = 'w',
  size = BOARD_SIZE,
  interactive = true,
  showStatus = true,
  showCoordinates = true,
  highlightMove,
  hint,
  resetKey = 0,
}: Props) {
  const styles = useStyles();
  const boardStyle = useBoardStyle();
  const [chess] = useState(() => {
    const c = new Chess();
    if (controlledFen || controlledPgn) {
      try {
        loadInto(c, controlledFen, controlledPgn);
      } catch (err) {
        console.warn('Failed to load initial position:', err);
      }
    }
    return c;
  });
  const [fen, setFen] = useState(chess.fen());
  const [selected, setSelected] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(() => lastMoveOf(chess));
  const [dragging, setDragging] = useState<DragState>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square; color: Color } | null>(null);
  const lastResetKey = useRef(resetKey);
  // The parent hands in fresh function objects on every render. The board is memoised (see below), so it must always
  // call the LATEST ones: keep them in a ref instead of closing over a stale render.
  const callbacks = useRef({ onMoveCountChange, onLocalMove });
  callbacks.current = { onMoveCountChange, onLocalMove };
  const pan = useRef(new Animated.ValueXY()).current;

  const squareSize = size / 8;
  const flipped = orientation === 'b';

  // Controlled mode: whenever the authoritative position changes (our own confirmed move,
  // the opponent's, the engine's, a replay step), load it into this board's chess.js instance.
  // Loading the full PGN (not just the FEN) keeps the move history intact.
  useEffect(() => {
    if (controlledFen === undefined && controlledPgn === undefined) return;
    const forced = lastResetKey.current !== resetKey;
    lastResetKey.current = resetKey;
    if (!forced && controlledFen !== undefined && controlledFen === chess.fen()) return;
    try {
      loadInto(chess, controlledFen, controlledPgn);
      setFen(chess.fen());
      setSelected(null);
      setDragging(null);
      setPromo(null);
      setLastMove(lastMoveOf(chess));
    } catch (err) {
      console.warn('Failed to load synced position:', err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controlledFen, controlledPgn, resetKey]);

  const legalMoves = useMemo<Move[]>(() => {
    if (!selected) return [];
    return chess.moves({ square: selected, verbose: true }) as Move[];
  }, [selected, fen]);

  const legalTargets = useMemo(() => new Set(legalMoves.map((m) => m.to)), [legalMoves]);
  const status = useMemo(() => describeStatus(chess), [fen]);
  const checkSquare = useMemo(
    () => (chess.isCheck() ? findKingSquare(chess, chess.turn()) : null),
    [fen]
  );

  const board = chess.board();
  const shownLastMove = highlightMove !== undefined ? highlightMove : lastMove;

  /** A pawn reaching the last rank by a legal move needs the player to choose the new piece. */
  function isPromotionMove(from: Square, to: Square): boolean {
    const piece = chess.get(from);
    if (!piece || piece.type !== 'p') return false;
    const lastRank = piece.color === 'w' ? '8' : '1';
    if (to[1] !== lastRank) return false;
    return chess.moves({ square: from, verbose: true }).some((m) => m.to === to);
  }

  function tryMove(from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n'): boolean {
    if (!interactive || from === to) return false;
    const piece = chess.get(from);
    if (piece && playableColor !== 'both' && piece.color !== playableColor) return false;

    if (!promotion && piece && isPromotionMove(from, to)) {
      setPromo({ from, to, color: piece.color });
      return true;
    }

    let result: Move | null = null;
    try {
      result = chess.move({ from, to, promotion: promotion ?? 'q' });
    } catch {
      return false; // illegal drop - chess.js throws; the piece just snaps back
    }
    if (result) {
      const newFen = chess.fen();
      setFen(newFen);
      setLastMove({ from: result.from as Square, to: result.to as Square });
      callbacks.current.onMoveCountChange?.(chess.history().length);
      callbacks.current.onLocalMove?.({
        fen: newFen,
        pgn: chess.pgn(),
        san: result.san,
        from: result.from,
        to: result.to,
        nextTurn: chess.turn(),
        moverColor: result.color as 'w' | 'b',
        isCheckmate: chess.isCheckmate(),
        isStalemate: chess.isStalemate(),
        isDraw: chess.isDraw(),
        promotion: result.promotion as LocalMoveInfo['promotion'],
      });
      return true;
    }
    return false;
  }

  function handleSquarePress(square: Square) {
    if (!interactive) return;
    if (selected) {
      if (selected === square) {
        setSelected(null);
        return;
      }
      if (legalTargets.has(square)) {
        tryMove(selected, square);
        setSelected(null);
        return;
      }
    }

    const piece = chess.get(square);
    const canSelect = piece && piece.color === chess.turn() && (playableColor === 'both' || piece.color === playableColor);
    if (canSelect) {
      setSelected(square);
    } else {
      setSelected(null);
    }
  }

  function handleDragStart(square: Square) {
    if (!interactive) return;
    const piece = chess.get(square);
    if (!piece || piece.color !== chess.turn()) return;
    if (playableColor !== 'both' && piece.color !== playableColor) return;
    pan.setValue({ x: 0, y: 0 });
    setSelected(square);
    setDragging({ square, type: piece.type, color: piece.color });
  }

  function handleDragRelease(square: Square, translationX: number, translationY: number) {
    const col = FILES.indexOf(square[0]);
    const row = RANKS.indexOf(square[1]);
    const displayCol = flipped ? 7 - col : col;
    const displayRow = flipped ? 7 - row : row;
    const targetDisplayCol = Math.min(7, Math.max(0, displayCol + Math.round(translationX / squareSize)));
    const targetDisplayRow = Math.min(7, Math.max(0, displayRow + Math.round(translationY / squareSize)));
    const targetCol = flipped ? 7 - targetDisplayCol : targetDisplayCol;
    const targetRow = flipped ? 7 - targetDisplayRow : targetDisplayRow;
    const targetSquare = (FILES[targetCol] + RANKS[targetRow]) as Square;

    tryMove(square, targetSquare);
    setSelected(null);
    setDragging(null);
    pan.setValue({ x: 0, y: 0 });
  }

  function choosePromotion(piece: 'q' | 'r' | 'b' | 'n') {
    const pending = promo;
    setPromo(null);
    if (pending) tryMove(pending.from, pending.to, piece);
  }

  function handleNewGame() {
    chess.reset();
    setPromo(null);
    setFen(chess.fen());
    setSelected(null);
    setLastMove(null);
    setDragging(null);
    pan.setValue({ x: 0, y: 0 });
    callbacks.current.onMoveCountChange?.(0);
  }

  // Stable handlers for the squares (same function identity on every render), always forwarding to the latest closures.
  const live = useRef({ press: handleSquarePress, dragStart: handleDragStart, dragRelease: handleDragRelease });
  live.current = { press: handleSquarePress, dragStart: handleDragStart, dragRelease: handleDragRelease };
  const onSquarePress = useCallback((sq: Square) => live.current.press(sq), []);
  const onSquareDragStart = useCallback((sq: Square) => live.current.dragStart(sq), []);
  const onSquareDragRelease = useCallback((sq: Square, tx: number, ty: number) => live.current.dragRelease(sq, tx, ty), []);

  const dragCol = dragging ? FILES.indexOf(dragging.square[0]) : 0;
  const dragRow = dragging ? RANKS.indexOf(dragging.square[1]) : 0;
  const dragDisplayCol = flipped ? 7 - dragCol : dragCol;
  const dragDisplayRow = flipped ? 7 - dragRow : dragRow;

  const rows = [0, 1, 2, 3, 4, 5, 6, 7];

  return (
    <View style={styles.wrapper}>
      {showStatus && <Text style={styles.status}>{status}</Text>}

      <View style={[styles.board, { width: size, height: size }]}>
        {rows.map((displayRow) =>
          rows.map((displayCol) => {
            const rowIndex = flipped ? 7 - displayRow : displayRow;
            const colIndex = flipped ? 7 - displayCol : displayCol;
            const piece = board[rowIndex][colIndex];
            const square = (FILES[colIndex] + RANKS[rowIndex]) as Square;
            const isDark = (rowIndex + colIndex) % 2 === 1;
            const isDragOrigin = dragging?.square === square;

            return (
              <ChessSquare
                key={square}
                square={square}
                size={squareSize}
                pieceType={piece?.type}
                pieceColor={piece?.color}
                isDark={isDark}
                lightColor={boardStyle.light}
                darkColor={boardStyle.dark}
                isSelected={selected === square}
                isHint={!!hint && hint.includes(square)}
                isLastMove={!!shownLastMove && (shownLastMove.from === square || shownLastMove.to === square)}
                isCheck={checkSquare === square}
                isLegalTarget={legalTargets.has(square)}
                isDragging={isDragOrigin}
                draggable={interactive && !!piece && piece.color === chess.turn()}
                interactive={interactive}
                fileLabel={showCoordinates && displayRow === 7 ? FILES[colIndex] : undefined}
                rankLabel={showCoordinates && displayCol === 0 ? RANKS[rowIndex] : undefined}
                pan={pan}
                onPress={onSquarePress}
                onDragStart={onSquareDragStart}
                onDragRelease={onSquareDragRelease}
              />
            );
          })
        )}

        {dragging && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.floatingPiece,
              {
                width: squareSize,
                height: squareSize,
                left: dragDisplayCol * squareSize,
                top: dragDisplayRow * squareSize,
                transform: pan.getTranslateTransform(),
              },
            ]}
          >
            <PieceGlyph type={dragging.type} color={dragging.color} size={squareSize} />
          </Animated.View>
        )}

        {promo && (
          <Pressable style={styles.promoBackdrop} onPress={() => setPromo(null)}>
            <View style={styles.promoCard}>
              <Text style={styles.promoTitle}>Promote to</Text>
              <View style={styles.promoRow}>
                {(['q', 'r', 'b', 'n'] as const).map((type) => (
                  <Pressable
                    key={type}
                    onPress={() => choosePromotion(type)}
                    style={({ pressed }) => [styles.promoChoice, pressed && styles.promoChoicePressed]}
                    accessibilityLabel={`Promote to ${PROMO_NAMES[type]}`}
                  >
                    <PieceGlyph type={type} color={promo.color} size={Math.min(64, squareSize * 0.95)} />
                  </Pressable>
                ))}
              </View>
            </View>
          </Pressable>
        )}
      </View>

      {controlledFen === undefined && controlledPgn === undefined && interactive && (
        <Pressable style={styles.newGameButton} onPress={handleNewGame}>
          <Text style={styles.newGameText}>New Game</Text>
        </Pressable>
      )}
    </View>
  );
}

function sameMove(a: Props['highlightMove'], b: Props['highlightMove']): boolean {
  if (a === b) return true;
  return !!a && !!b && a.from === b.from && a.to === b.to;
}
function sameList(a: string[] | null | undefined, b: string[] | null | undefined): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  return a.every((x, i) => x === b[i]);
}

/**
 * Memoised on the board's DATA props only (position, orientation, size, flags, highlights). The game screen re-renders
 * every second for the clocks and for chat / video changes; none of that should rebuild 64 squares and 32 pieces,
 * because a busy JavaScript thread is what makes a tap feel late. Function props are read through a ref above.
 */
export const ChessBoard = memo(
  ChessBoardView,
  (a, b) =>
    a.fen === b.fen &&
    a.pgn === b.pgn &&
    a.playableColor === b.playableColor &&
    a.orientation === b.orientation &&
    a.size === b.size &&
    a.interactive === b.interactive &&
    a.showStatus === b.showStatus &&
    a.showCoordinates === b.showCoordinates &&
    a.resetKey === b.resetKey &&
    sameMove(a.highlightMove, b.highlightMove) &&
    sameList(a.hint, b.hint),
);

const PROMO_NAMES = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' } as const;

const useStyles = makeStyles((colors) => StyleSheet.create({
  promoBackdrop: {
    position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
    backgroundColor: colors.dl('rgba(10, 8, 24, 0.55)', 'rgba(20, 18, 43, 0.4)'),
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 60,
    elevation: 60,
  },
  promoCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 8,
  },
  promoTitle: { color: colors.inkText(0.7), fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  promoRow: { flexDirection: 'row', gap: 6 },
  promoChoice: {
    borderRadius: 12,
    padding: 2,
    backgroundColor: colors.ink(0.08),
  },
  promoChoicePressed: { backgroundColor: colors.gold(0.35) },
  wrapper: {
    alignItems: 'center',
  },
  status: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  board: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderRadius: 8,
    overflow: 'hidden',
  },
  floatingPiece: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
    elevation: 50,
  },
  newGameButton: {
    marginTop: 18,
    paddingVertical: 10,
    paddingHorizontal: 22,
    borderRadius: 8,
    backgroundColor: colors.dl('#3A3552', '#E3DFD3'),
  },
  newGameText: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 14,
  },
}));
