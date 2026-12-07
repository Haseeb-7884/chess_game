// Time controls: a base time plus EITHER a per-move (Fischer) increment, like "3+2", OR a simple
// delay, like "5|3" (the mover's clock waits 3 seconds at the start of every turn before it starts
// running; unused delay is never banked). A game uses one or the other, never both.
// Category follows the common estimate: base + 40 * increment (+ 20 * delay) seconds.

export type TimeControl = {
  minutes: number; // base time per side, in minutes (supports fractions, e.g. 0.5)
  incrementSec: number; // seconds added to the mover's clock after each move
  delaySec?: number; // seconds the mover's clock waits at the start of each turn (instead of an increment)
};

export type ClockRule = 'increment' | 'delay';

export type TimeCategory = 'Bullet' | 'Blitz' | 'Rapid' | 'Classical';

export const MIN_BASE_MINUTES = 0.5; // 30s  (matches the games_time_control_range check in SQL)
export const MAX_BASE_MINUTES = 180; // 3h
export const MAX_INCREMENT_SEC = 180;
export const MAX_DELAY_SEC = 180;

export const DEFAULT_TIME_CONTROL: TimeControl = { minutes: 10, incrementSec: 0 };

export const PRESET_GROUPS: Array<{ category: TimeCategory; options: TimeControl[] }> = [
  {
    category: 'Bullet',
    options: [
      { minutes: 1, incrementSec: 0 },
      { minutes: 1, incrementSec: 1 },
      { minutes: 2, incrementSec: 1 },
    ],
  },
  {
    category: 'Blitz',
    options: [
      { minutes: 3, incrementSec: 0 },
      { minutes: 3, incrementSec: 2 },
      { minutes: 5, incrementSec: 0 },
      { minutes: 5, incrementSec: 3 },
    ],
  },
  {
    category: 'Rapid',
    options: [
      { minutes: 10, incrementSec: 0 },
      { minutes: 10, incrementSec: 5 },
      { minutes: 15, incrementSec: 10 },
      { minutes: 30, incrementSec: 0 },
    ],
  },
];

export function toMs(tc: TimeControl): { timeControlMs: number; incrementMs: number; delayMs: number } {
  return {
    timeControlMs: Math.round(tc.minutes * 60_000),
    incrementMs: Math.round(tc.incrementSec * 1000),
    delayMs: Math.round((tc.delaySec ?? 0) * 1000),
  };
}

export function categoryFor(timeControlMs: number, incrementMs: number, delayMs = 0): TimeCategory {
  const estimatedSec = timeControlMs / 1000 + 40 * (incrementMs / 1000) + 20 * (delayMs / 1000);
  if (estimatedSec < 180) return 'Bullet';
  if (estimatedSec < 480) return 'Blitz';
  if (estimatedSec < 1500) return 'Rapid';
  return 'Classical';
}

function formatBase(timeControlMs: number): string {
  const minutes = timeControlMs / 60_000;
  if (Number.isInteger(minutes)) return String(minutes);
  // e.g. 30s -> "½", 90s -> "1.5"
  if (minutes === 0.5) return '½';
  return String(Math.round(minutes * 100) / 100);
}

/** "10+0", "3+2", "½+0" for an increment; "5|3" for a delay. */
export function formatTimeControl(timeControlMs: number, incrementMs: number, delayMs = 0): string {
  if (delayMs > 0) return `${formatBase(timeControlMs)}|${Math.round(delayMs / 1000)}`;
  return `${formatBase(timeControlMs)}+${Math.round(incrementMs / 1000)}`;
}

/** "Rapid · 10+0" */
export function describeTimeControl(timeControlMs: number, incrementMs: number, delayMs = 0): string {
  return `${categoryFor(timeControlMs, incrementMs, delayMs)} · ${formatTimeControl(timeControlMs, incrementMs, delayMs)}`;
}

/** Same, straight from a games row (delay_ms is missing until supabase/schema_games_v6.sql is run). */
export function describeGame(g: { time_control_ms: number; increment_ms: number; delay_ms?: number | null }): string {
  return describeTimeControl(g.time_control_ms, g.increment_ms, g.delay_ms ?? 0);
}

export function sameTimeControl(a: TimeControl, b: TimeControl): boolean {
  return a.minutes === b.minutes && a.incrementSec === b.incrementSec && (a.delaySec ?? 0) === (b.delaySec ?? 0);
}

export type CustomValidation = { ok: true; value: TimeControl } | { ok: false; error: string };

export function parseCustom(minutesText: string, incrementText: string, rule: ClockRule = 'increment'): CustomValidation {
  const minutes = Number(minutesText.replace(',', '.'));
  const extraSec = incrementText.trim() === '' ? 0 : Number(incrementText);
  if (!Number.isFinite(minutes) || minutesText.trim() === '') {
    return { ok: false, error: 'Enter the time per side in minutes.' };
  }
  if (minutes < MIN_BASE_MINUTES || minutes > MAX_BASE_MINUTES) {
    return { ok: false, error: `Time must be between ${MIN_BASE_MINUTES} and ${MAX_BASE_MINUTES} minutes.` };
  }
  const max = rule === 'delay' ? MAX_DELAY_SEC : MAX_INCREMENT_SEC;
  if (!Number.isFinite(extraSec) || !Number.isInteger(extraSec) || extraSec < 0 || extraSec > max) {
    return { ok: false, error: `${rule === 'delay' ? 'Delay' : 'Increment'} must be a whole number from 0 to ${max} seconds.` };
  }
  if (rule === 'delay') return { ok: true, value: { minutes, incrementSec: 0, delaySec: extraSec } };
  return { ok: true, value: { minutes, incrementSec: extraSec } };
}
