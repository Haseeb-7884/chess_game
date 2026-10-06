// Server-side move validation for Chessverse (Phase 1, Item 3: "never trust the client").
//
// The client only says WHICH move it wants (from, to, promotion). This module replays the game
// from what the server already stores, checks that the move is legal for the player whose turn it
// is, and derives the new position / PGN / result itself - nothing the client computed is trusted.
import { Chess } from 'npm:chess.js@1.4.0';

export type GameState = {
  fen: string;
  pgn: string | null;
  turn: 'w' | 'b';
  white_id: string;
  black_id: string | null;
  status: string;
  move_count: number;
};

export type MoveInput = {
  from?: unknown;
  to?: unknown;
  promotion?: unknown;
  expectedMoveCount?: unknown;
};

export type ValidMove = {
  ok: true;
  fen: string;
  pgn: string;
  nextTurn: 'w' | 'b';
  status: 'active' | 'completed';
  result: 'white' | 'black' | 'draw' | null;
  endReason: 'checkmate' | 'draw' | null;
  san: string;
};

export type InvalidMove = { ok: false; code: string; message: string; httpStatus: number };

const fail = (code: string, message: string, httpStatus: number): InvalidMove => ({
  ok: false,
  code,
  message,
  httpStatus,
});

const SQUARE = /^[a-h][1-8]$/;

export function validateMove(game: GameState, userId: string, input: MoveInput): ValidMove | InvalidMove {
  if (game.status !== 'active') return fail('GAME_NOT_ACTIVE', 'Game is not active', 409);

  const color: 'w' | 'b' | null = userId === game.white_id ? 'w' : userId === game.black_id ? 'b' : null;
  if (!color) return fail('NOT_PARTICIPANT', 'Not a participant', 403);
  if (game.turn !== color) return fail('NOT_YOUR_TURN', 'Not your turn', 409);

  if (typeof input.expectedMoveCount === 'number' && input.expectedMoveCount !== game.move_count) {
    return fail('STALE_POSITION', 'The position has changed', 409);
  }

  const { from, to } = input;
  if (typeof from !== 'string' || typeof to !== 'string' || !SQUARE.test(from) || !SQUARE.test(to)) {
    return fail('BAD_REQUEST', 'A move needs valid from/to squares', 400);
  }
  let promotion: string | undefined;
  if (input.promotion !== undefined && input.promotion !== null) {
    if (typeof input.promotion !== 'string' || !/^[qrbn]$/.test(input.promotion)) {
      return fail('BAD_REQUEST', 'Invalid promotion piece', 400);
    }
    promotion = input.promotion;
  }

  // Rebuild the game from its stored history (keeps repetition / 50-move state), and make sure it
  // agrees with the stored position; otherwise trust the stored FEN.
  const chess = new Chess();
  try {
    if (game.pgn && game.pgn.trim()) chess.loadPgn(game.pgn);
  } catch {
    /* fall back to the FEN below */
  }
  if (chess.fen() !== game.fen) {
    try {
      chess.load(game.fen);
    } catch {
      return fail('BAD_STATE', 'Stored position is invalid', 500);
    }
  }
  if (chess.turn() !== color) return fail('NOT_YOUR_TURN', 'Not your turn', 409);

  let move;
  try {
    move = chess.move({ from, to, promotion });
  } catch {
    return fail('ILLEGAL_MOVE', 'Illegal move', 422);
  }

  const checkmate = chess.isCheckmate();
  const draw = !checkmate && chess.isDraw();
  return {
    ok: true,
    fen: chess.fen(),
    pgn: chess.pgn(),
    nextTurn: chess.turn(),
    status: checkmate || draw ? 'completed' : 'active',
    result: checkmate ? (color === 'w' ? 'white' : 'black') : draw ? 'draw' : null,
    endReason: checkmate ? 'checkmate' : draw ? 'draw' : null,
    san: move.san,
  };
}
