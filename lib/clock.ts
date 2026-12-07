import type { GameRow } from './game';

export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

// Remaining time for one side, computed locally between server updates: if it's that
// side's turn, subtract the time elapsed since the server-recorded turn start from
// their stored clock (minus the game's delay, if it has one: the clock only starts running
// once the delay has passed); otherwise their clock is simply whatever was last stored.
export function remainingMsFor(color: 'w' | 'b', game: GameRow, now: number): number {
  const stored = (color === 'w' ? game.white_clock_ms : game.black_clock_ms) ?? game.time_control_ms;
  if (game.status === 'active' && game.turn === color) {
    const startedAt = game.turn_started_at ? new Date(game.turn_started_at).getTime() : now;
    const delay = game.delay_ms ?? 0;
    return Math.max(0, stored - Math.max(0, now - startedAt - delay));
  }
  return Math.max(0, stored);
}

// "Low time" scales with the time control so a 1-minute game doesn't start in the red zone:
// 30s / 10s for normal controls, a quarter / a tenth of the base time for very short ones.
export function lowThresholdMs(game: GameRow): number {
  return Math.min(30000, game.time_control_ms * 0.25);
}
export function criticalThresholdMs(game: GameRow): number {
  return Math.min(10000, game.time_control_ms * 0.1);
}

