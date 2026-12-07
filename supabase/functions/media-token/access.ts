// Who may join a game's voice & video room. Pure logic (no imports) so it is unit-tested in Node (tools/media).
//
// Only the two players of an ACTIVE game get a pass. Anyone else - including a signed-in user who guesses a game id -
// gets the same "not a participant" answer, whether or not the game exists, so the function can't be used to probe.

export type GameForMedia = {
  id: string;
  white_id: string;
  black_id: string | null;
  status: string;
};

export type AccessDecision =
  | { ok: true; role: 'white' | 'black'; room: string }
  | { ok: false; status: number; code: string; message: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function roomName(gameId: string): string {
  return `chessverse-game-${gameId}`;
}

export function decideAccess(game: GameForMedia | null, userId: string): AccessDecision {
  const notYours = {
    ok: false as const,
    status: 403,
    code: 'NOT_PARTICIPANT',
    message: 'You are not a player in this game',
  };
  if (!game || !userId) return notYours;
  const isWhite = game.white_id === userId;
  const isBlack = game.black_id !== null && game.black_id === userId;
  if (!isWhite && !isBlack) return notYours;
  if (game.status !== 'active') {
    return { ok: false, status: 409, code: 'GAME_NOT_ACTIVE', message: 'This game is not in progress' };
  }
  return { ok: true, role: isWhite ? 'white' : 'black', room: roomName(game.id) };
}

/** Best-effort per-instance throttle so a runaway client cannot hammer the function (the hosting layer adds its own). */
export class Throttle {
  private hits = new Map<string, number[]>();
  constructor(private max: number, private windowMs: number) {}
  allow(key: string, now: number): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) this.hits.clear();
    return true;
  }
}
