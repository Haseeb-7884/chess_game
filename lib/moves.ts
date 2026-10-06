import { Chess } from 'chess.js';

export type ParsedMove = {
  san: string;
  from: string;
  to: string;
  color: 'w' | 'b';
  /** FEN after this move was played. */
  fen: string;
};

export const START_FEN = new Chess().fen();

/** Parses a stored PGN into per-move records (empty for a missing/blank/invalid PGN). */
export function parseMoves(pgn: string | null | undefined): ParsedMove[] {
  if (!pgn || !pgn.trim()) return [];
  try {
    const chess = new Chess();
    chess.loadPgn(pgn);
    return chess.history({ verbose: true }).map((m) => ({
      san: m.san,
      from: m.from,
      to: m.to,
      color: m.color,
      fen: m.after,
    }));
  } catch {
    return [];
  }
}

export type MovePair = { number: number; white?: ParsedMove; black?: ParsedMove; whitePly: number; blackPly: number };

/** Groups moves into numbered rows: 1. e4 e5 / 2. Nf3 Nc6 ... (ply numbers are 1-based). */
export function toPairs(moves: ParsedMove[]): MovePair[] {
  const pairs: MovePair[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    pairs.push({
      number: i / 2 + 1,
      white: moves[i],
      black: moves[i + 1],
      whitePly: i + 1,
      blackPly: i + 2,
    });
  }
  return pairs;
}

export function lastMoveFrom(moves: ParsedMove[]): { from: string; to: string } | null {
  const last = moves[moves.length - 1];
  return last ? { from: last.from, to: last.to } : null;
}

/** Adds standard PGN tag headers so the game can be pasted into any chess app. */
export function buildExportPgn(
  pgn: string,
  info: { white: string; black: string; result: '1-0' | '0-1' | '1/2-1/2' | '*'; date?: Date; event?: string }
): string {
  const d = info.date ?? new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const headers = [
    `[Event "${info.event ?? 'Chessverse game'}"]`,
    `[Site "Chessverse"]`,
    `[Date "${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}"]`,
    `[White "${info.white}"]`,
    `[Black "${info.black}"]`,
    `[Result "${info.result}"]`,
  ].join('\n');
  const body = pgn.trim();
  return `${headers}\n\n${body ? `${body} ` : ''}${info.result}`.trim();
}

export function resultToken(result: 'white' | 'black' | 'draw' | null): '1-0' | '0-1' | '1/2-1/2' | '*' {
  if (result === 'white') return '1-0';
  if (result === 'black') return '0-1';
  if (result === 'draw') return '1/2-1/2';
  return '*';
}
