// What goes over the wire between the two players, and the rules for accepting it. Everything received is untrusted:
// it is type-checked, length-limited and cleaned before it can reach the screen.
import { emojiOf, phraseOf } from './catalog';

export const PROTOCOL_VERSION = 1;
/** Longest typed message, in characters. Short on purpose: this is a chat beside a chess game, not a messenger. */
export const MAX_TEXT = 140;

export type ChatEvent = 'rx' | 'tx' | 'hi';
export const CHAT_EVENTS: readonly ChatEvent[] = ['rx', 'tx', 'hi'];

export type Incoming =
  | { event: 'rx'; kind: 'emoji' | 'phrase'; id: string }
  | { event: 'tx'; text: string }
  | { event: 'hi'; typed: boolean; reply: boolean };

// Control characters, zero-width characters and the "bidi override" characters that can make text read backwards or
// hide what it really says.
// eslint-disable-next-line no-control-regex
const INVISIBLE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
const LINKS = /\b(?:https?:\/\/|www\.)\S+/gi;

/** A clean, single-line message of at most MAX_TEXT characters; null when nothing usable is left. */
export function cleanText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let s = raw.length > 2000 ? raw.slice(0, 2000) : raw;
  s = s.replace(/[\t\r\n]+/g, ' ').replace(INVISIBLE, '');
  s = s.replace(LINKS, '[link]');
  s = s.replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const chars = Array.from(s); // counts whole characters, so an emoji is never cut in half
  if (chars.length > MAX_TEXT) s = chars.slice(0, MAX_TEXT).join('').trim();
  return s || null;
}

/** Turns a received (event, payload) into something safe to act on, or null for anything that is not exactly ours. */
export function parseIncoming(event: string, payload: unknown): Incoming | null {
  if (!payload || typeof payload !== 'object') return null;
  const p = payload as Record<string, unknown>;
  if (p.v !== PROTOCOL_VERSION) return null;
  if (event === 'rx') {
    if (p.k === 'e' && emojiOf(p.i)) return { event: 'rx', kind: 'emoji', id: p.i as string };
    if (p.k === 'p' && phraseOf(p.i)) return { event: 'rx', kind: 'phrase', id: p.i as string };
    return null;
  }
  if (event === 'tx') {
    const text = cleanText(p.t);
    return text ? { event: 'tx', text } : null;
  }
  if (event === 'hi') {
    if (typeof p.typed !== 'boolean') return null;
    return { event: 'hi', typed: p.typed, reply: p.reply === true };
  }
  return null;
}

export const buildReaction = (kind: 'emoji' | 'phrase', id: string) => ({ v: PROTOCOL_VERSION, k: kind === 'emoji' ? 'e' : 'p', i: id });
export const buildText = (text: string) => ({ v: PROTOCOL_VERSION, t: text });
export const buildHello = (typed: boolean, reply: boolean) => ({ v: PROTOCOL_VERSION, typed, reply });

/** Allows at most `max` things per `windowMs`, and no two closer than `minGapMs`; the rest are refused. */
export class SlidingLimiter {
  private times: number[] = [];
  constructor(
    private max: number,
    private windowMs: number,
    private minGapMs: number,
  ) {}

  allow(now: number): boolean {
    const last = this.times[this.times.length - 1];
    if (last !== undefined && now - last < this.minGapMs) return false;
    this.times = this.times.filter((t) => now - t < this.windowMs);
    if (this.times.length >= this.max) return false;
    this.times.push(now);
    return true;
  }
}
