// Quick reactions: the safe fallback when the camera / microphone are off, denied, or the connection is too weak.
// A fixed set of ids instead of free text: nothing abusive can be sent, nothing needs moderating, and a payload is a
// handful of bytes.
import { REACTION_IDS, type ReactionId } from './types';

export const REACTION_EMOJI: Record<ReactionId, string> = {
  like: '👍',
  clap: '👏',
  wow: '😮',
  oops: '😅',
  gg: '🤝',
};

export const REACTION_LABEL: Record<ReactionId, string> = {
  like: 'Thumbs up',
  clap: 'Applause',
  wow: 'Wow',
  oops: 'Oops',
  gg: 'Good game',
};

const PREFIX = 'r:';

export function encodeReaction(id: ReactionId): string {
  return PREFIX + id;
}

/** Returns the reaction id, or null for anything that is not exactly one of ours. */
export function decodeReaction(text: string): ReactionId | null {
  if (typeof text !== 'string' || !text.startsWith(PREFIX)) return null;
  const id = text.slice(PREFIX.length);
  return (REACTION_IDS as readonly string[]).includes(id) ? (id as ReactionId) : null;
}

/** Allows one reaction per `gapMs`; the rest are silently dropped (both when sending and when receiving). */
export class RateLimiter {
  private last = -Infinity;
  constructor(private gapMs: number) {}
  allow(now: number): boolean {
    if (now - this.last < this.gapMs) return false;
    this.last = now;
    return true;
  }
}
