import { isRequestTimeout } from './netFetch';
import { supabase } from './supabase';

export type GameRow = {
  id: string;
  room_code: string;
  white_id: string;
  black_id: string | null;
  fen: string;
  pgn: string;
  turn: 'w' | 'b';
  status: 'waiting' | 'active' | 'completed';
  result: 'white' | 'black' | 'draw' | null;
  end_reason: 'checkmate' | 'resignation' | 'draw_agreed' | 'draw' | 'timeout' | null;
  move_count: number;
  draw_offered_by: string | null;
  is_quick_match: boolean;
  invited_id: string | null;
  time_control_ms: number;
  increment_ms: number;
  delay_ms?: number; // simple delay (see supabase/schema_games_v6.sql); absent until that SQL is run
  white_clock_ms: number | null;
  black_clock_ms: number | null;
  turn_started_at: string | null;
  created_at: string;
  updated_at: string;
};

function randomRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I - easy to read aloud
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

export type CreateGameOptions = {
  invitedId?: string;
  timeControlMs?: number;
  incrementMs?: number;
  delayMs?: number;
};

export async function createGame(userId: string, options: CreateGameOptions = {}): Promise<GameRow> {
  const room_code = randomRoomCode();
  const payload: Record<string, unknown> = { room_code, white_id: userId };
  if (options.invitedId) payload.invited_id = options.invitedId;
  if (options.timeControlMs !== undefined) payload.time_control_ms = options.timeControlMs;
  if (options.incrementMs !== undefined) payload.increment_ms = options.incrementMs;
  // Only sent for delay games, so everything else keeps working before schema_games_v6.sql is run.
  if (options.delayMs && options.delayMs > 0) payload.delay_ms = options.delayMs;
  const { data, error } = await supabase.from('games').insert(payload).select().single();
  if (error) throw (options.delayMs ? delayNeedsUpdate(error) : error);
  return data as GameRow;
}

export async function joinGame(roomCode: string): Promise<GameRow> {
  const { data, error } = await supabase.rpc('join_game', {
    p_room_code: roomCode.trim().toUpperCase(),
  });
  if (error) throw error;
  return data as GameRow;
}

export async function findOrCreateQuickMatch(timeControlMs = 600000, incrementMs = 0, delayMs = 0): Promise<GameRow> {
  const args: Record<string, number> = { p_time_control_ms: timeControlMs, p_increment_ms: incrementMs };
  // Only sent for delay games, so everything else keeps working before schema_games_v6.sql is run.
  if (delayMs > 0) args.p_delay_ms = delayMs;
  const { data, error } = await supabase.rpc('find_or_create_quick_match', args);
  if (error) throw (delayMs > 0 ? delayNeedsUpdate(error) : error);
  return data as GameRow;
}

// A delay game on a database that has not had supabase/schema_games_v6.sql run yet: say so plainly.
function delayNeedsUpdate(error: { message?: string }): Error {
  const msg = String(error?.message ?? '');
  if (/delay_ms/i.test(msg)) {
    return new Error('Delay time controls need the latest database update (supabase/schema_games_v6.sql). Pick an increment time control for now.');
  }
  return error as unknown as Error;
}

export async function fetchIncomingChallenges(userId: string): Promise<GameRow[]> {
  const { data, error } = await supabase
    .from('games')
    .select('*')
    .eq('invited_id', userId)
    .eq('status', 'waiting')
    .order('created_at', { ascending: false });
  if (error) {
    console.warn('Could not load incoming challenges:', error.message);
    return [];
  }
  return (data ?? []) as GameRow[];
}

export async function fetchSentChallenges(userId: string): Promise<GameRow[]> {
  const { data, error } = await supabase
    .from('games')
    .select('*')
    .eq('white_id', userId)
    .not('invited_id', 'is', null)
    .eq('status', 'waiting')
    .order('created_at', { ascending: false });
  if (error) {
    console.warn('Could not load sent challenges:', error.message);
    return [];
  }
  return (data ?? []) as GameRow[];
}

export async function declineChallenge(gameId: string): Promise<void> {
  const { error } = await supabase.rpc('decline_challenge', { p_game_id: gameId });
  if (error) throw error;
}

export async function cancelChallenge(gameId: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_challenge', { p_game_id: gameId });
  if (error) throw error;
}

/** Fires whenever a challenge involving this user is created, accepted, or changes. */
export function subscribeToChallenges(userId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`challenges:${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'games', filter: `invited_id=eq.${userId}` },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'games', filter: `white_id=eq.${userId}` },
      () => onChange()
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

export async function fetchGame(gameId: string): Promise<GameRow | null> {
  const { data, error } = await supabase.from('games').select('*').eq('id', gameId).single();
  if (error) return null;
  return data as GameRow;
}

export type SubmitMoveArgs = {
  fen: string;
  pgn: string;
  nextTurn: 'w' | 'b';
  status?: 'active' | 'completed';
  result?: 'white' | 'black' | 'draw' | null;
  endReason?: GameRow['end_reason'];
  /** For server-side validation: the move itself and the position it was played from. */
  from?: string;
  to?: string;
  promotion?: string;
  expectedMoveCount?: number;
};

/** An error that means "the request may not have reached the server" - safe to retry later. */
function retryable(message: string, cause?: unknown): Error {
  const err = new Error(message) as Error & { retryable: boolean; cause?: unknown };
  err.retryable = true;
  err.cause = cause;
  return err;
}

/**
 * True when a failed request should simply be retried (no connection, timeout, gateway hiccup),
 * as opposed to the server answering "no" (illegal move, not your turn, game over ...).
 */
export function isRetryableError(err: unknown): boolean {
  const e = err as { retryable?: boolean; code?: string; message?: string; status?: number } | null;
  if (!e) return false;
  if (e.retryable) return true;
  if (typeof e.status === 'number' && e.status >= 500) return true;
  // Postgres / PostgREST errors always carry a code (P0001, 42501, PGRST...). A client-side
  // fetch failure has none.
  if (e.code && String(e.code).length > 0) return false;
  return /failed to fetch|network request failed|networkerror|load failed|timed? ?out|abort|econn|enotfound|offline|fetch/i.test(
    String(e.message ?? err)
  );
}

// null = not tried yet, true = the make-move Edge Function works, false = not available (use the RPC).
let validatedMoves: boolean | null = null;

/**
 * Can this device reach the server at all? Any answer counts, even an error: it means the connection is fine.
 * Used to tell "offline" apart from "only the make-move function is unreachable" - a browser reports a function
 * that is not deployed (404 without CORS headers) exactly like a lost connection.
 */
async function serverReachable(): Promise<boolean> {
  try {
    const { error } = await supabase.rpc('server_time');
    return !error || Boolean((error as { code?: string }).code);
  } catch {
    return false;
  }
}

async function submitViaEdgeFunction(gameId: string, args: SubmitMoveArgs): Promise<GameRow | undefined> {
  const { data, error } = await supabase.functions.invoke('make-move', {
    body: {
      gameId,
      from: args.from,
      to: args.to,
      promotion: args.promotion,
      expectedMoveCount: args.expectedMoveCount,
    },
  });
  if (!error) {
    validatedMoves = true;
    return data as GameRow;
  }
  const name = (error as { name?: string }).name;
  const response = (error as { context?: Response }).context;
  if (name === 'FunctionsFetchError') {
    // Too slow (weak connection): the function may well exist and even have applied the move - just retry. Never
    // read a timeout as "function not deployed", or one slow request would switch this session to the backup path.
    if (isRequestTimeout(error)) throw retryable('Request timed out', error);
    // Offline - or the function simply is not there / not reachable from this browser. If the server answers
    // other requests it is the second case: use the plain RPC instead of retrying the function forever.
    if (validatedMoves !== true && (await serverReachable())) {
      validatedMoves = false;
      return undefined;
    }
    throw retryable('Network request failed', error);
  }
  const status = response && typeof response.status === 'number' ? response.status : 0;
  if (status === 404 && validatedMoves !== true) {
    validatedMoves = false; // function not deployed yet - fall back to the plain RPC
    return undefined;
  }
  if (name === 'FunctionsRelayError' || status >= 500) {
    // A function that has never worked in this session and now fails with a server error: send this move the
    // plain way (the next move tries the function again). Once it has worked, a server error is just retried.
    if (validatedMoves !== true) return undefined;
    throw retryable(`Server error (${status || 'relay'})`, error);
  }
  let message = 'Move rejected';
  let code = 'MOVE_REJECTED';
  try {
    const body = response ? await response.json() : null;
    if (body?.error) message = String(body.error);
    if (body?.code) code = String(body.code);
  } catch {
    /* keep defaults */
  }
  throw Object.assign(new Error(message), { code });
}

export async function submitMove(gameId: string, args: SubmitMoveArgs): Promise<GameRow> {
  // Preferred path: the server re-derives the position from the move itself and refuses illegal
  // moves (supabase/functions/make-move). Falls back to the direct RPC until that is deployed.
  if (validatedMoves !== false && args.from && args.to) {
    const row = await submitViaEdgeFunction(gameId, args);
    if (row) return row;
  }
  const { data, error } = await supabase.rpc('make_move', {
    p_game_id: gameId,
    p_fen: args.fen,
    p_pgn: args.pgn,
    p_next_turn: args.nextTurn,
    p_status: args.status ?? 'active',
    p_result: args.result ?? null,
    p_end_reason: args.endReason ?? null,
  });
  if (error) throw error;
  return data as GameRow;
}

export async function resignGame(gameId: string): Promise<GameRow> {
  const { data, error } = await supabase.rpc('resign_game', { p_game_id: gameId });
  if (error) throw error;
  return data as GameRow;
}

export async function offerDraw(gameId: string): Promise<GameRow> {
  const { data, error } = await supabase.rpc('offer_draw', { p_game_id: gameId });
  if (error) throw error;
  return data as GameRow;
}

export async function respondDraw(gameId: string, accept: boolean): Promise<GameRow> {
  const { data, error } = await supabase.rpc('respond_draw', {
    p_game_id: gameId,
    p_accept: accept,
  });
  if (error) throw error;
  return data as GameRow;
}

export async function claimTimeout(gameId: string, color: 'w' | 'b'): Promise<GameRow> {
  const { data, error } = await supabase.rpc('claim_timeout', {
    p_game_id: gameId,
    p_color: color,
  });
  if (error) throw error;
  return data as GameRow;
}

export function subscribeToGame(gameId: string, onChange: (game: GameRow) => void): () => void {
  const channel = supabase
    .channel(`game:${gameId}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'games', filter: `id=eq.${gameId}` },
      (payload) => onChange(payload.new as GameRow)
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

/**
 * How many ms the server's clock is ahead of this device's (negative = behind), measured with
 * a round-trip midpoint. Returns 0 if it can't be measured, so clocks still run (just unadjusted).
 */
export async function getServerOffsetMs(): Promise<number> {
  const before = Date.now();
  const { data, error } = await supabase.rpc('server_time');
  const after = Date.now();
  if (error || !data) return 0;
  const serverMs = new Date(data as string).getTime();
  if (!Number.isFinite(serverMs)) return 0;
  return serverMs - (before + after) / 2;
}

/** The most recent game I'm playing that is still running (used to put me back in it after a restart). */
export async function fetchActiveGame(userId: string): Promise<GameRow | null> {
  const { data, error } = await supabase
    .from('games')
    .select('*')
    .eq('status', 'active')
    .or(`white_id.eq.${userId},black_id.eq.${userId}`)
    .order('updated_at', { ascending: false })
    .limit(1);
  if (error || !data || data.length === 0) return null;
  return data[0] as GameRow;
}

export type PresenceHandle = {
  /** Tell the opponent I'm gone (app backgrounded / call) or back. */
  setAway: (away: boolean) => void;
  stop: () => void;
};

/**
 * Lightweight "is my opponent in the game screen right now" signal using Supabase Realtime presence
 * (no database table). `onOpponent(true|false)` fires whenever the opponent joins/leaves.
 * Everything here is best-effort: if presence is unavailable the callback simply never fires.
 */
export function trackPresence(
  gameId: string,
  selfId: string,
  onOpponent: (present: boolean) => void
): PresenceHandle {
  const channel = supabase.channel(`presence:game:${gameId}`, { config: { presence: { key: selfId } } });
  let subscribed = false;
  let away = false;

  const announce = () => {
    if (!subscribed) return;
    if (away) channel.untrack().catch(() => {});
    else channel.track({ at: Date.now() }).catch(() => {});
  };

  channel
    .on('presence', { event: 'sync' }, () => {
      const keys = Object.keys(channel.presenceState());
      onOpponent(keys.some((k) => k !== selfId));
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        subscribed = true;
        announce();
      }
    });

  return {
    setAway(next) {
      away = next;
      announce();
    },
    stop() {
      supabase.removeChannel(channel);
    },
  };
}
