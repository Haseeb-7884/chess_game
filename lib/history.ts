import { supabase } from './supabase';
import type { GameRow } from './game';

/** What the replay screen needs to show a finished game. */
export type ReplayTarget = {
  pgn: string;
  whiteName: string;
  blackName: string;
  whiteRating?: number | null;
  blackRating?: number | null;
  /** Which side the viewer played (the board is shown from their side). */
  myColor: 'w' | 'b';
  result: 'white' | 'black' | 'draw' | null;
  summary: string;
};

export async function fetchMyGames(userId: string, limit = 50): Promise<GameRow[]> {
  const { data, error } = await supabase
    .from('games')
    .select('*')
    .eq('status', 'completed')
    .or(`white_id.eq.${userId},black_id.eq.${userId}`)
    .order('updated_at', { ascending: false })
    .limit(limit);
  if (error) {
    console.warn('Could not load game history:', error.message);
    return [];
  }
  return (data ?? []) as GameRow[];
}

export type Outcome = 'won' | 'lost' | 'draw';

export function outcomeFor(game: GameRow, myColor: 'w' | 'b'): { outcome: Outcome; reason: string } {
  if (game.result === 'draw') {
    return { outcome: 'draw', reason: game.end_reason === 'draw_agreed' ? 'Draw agreed' : 'Draw' };
  }
  const iWon = (game.result === 'white' && myColor === 'w') || (game.result === 'black' && myColor === 'b');
  const reason =
    game.end_reason === 'checkmate'
      ? 'By checkmate'
      : game.end_reason === 'timeout'
        ? iWon
          ? 'Opponent ran out of time'
          : 'Ran out of time'
        : iWon
          ? 'Opponent resigned'
          : 'You resigned';
  return { outcome: iWon ? 'won' : 'lost', reason };
}

/** Usernames + ratings for a set of players, keyed by id (profiles are readable by every member). */
export async function fetchProfilesByIds(
  ids: string[]
): Promise<Record<string, { username: string; rating: number }>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (unique.length === 0) return {};
  const { data, error } = await supabase.from('profiles').select('id, username, rating').in('id', unique);
  if (error) {
    console.warn('Could not load opponent profiles:', error.message);
    return {};
  }
  const out: Record<string, { username: string; rating: number }> = {};
  for (const row of data ?? []) out[row.id as string] = { username: row.username, rating: row.rating };
  return out;
}
