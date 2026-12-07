// The fixed set of quick reactions. Only ids travel over the network, never the picture or the words: nothing
// abusive can be sent with them, they need no moderation, they are tiny, and each side shows them in its own
// language. (Typed messages are a separate, opt-in feature - see session.ts.)

export type EmojiId = 'like' | 'clap' | 'wow' | 'oops' | 'gg' | 'heart' | 'fire' | 'think';
export type PhraseId = 'gl' | 'hf' | 'nm' | 'wp' | 'gg' | 'ty' | 'op' | 'th' | 'tt' | 'hm';

export const EMOJIS: readonly { id: EmojiId; emoji: string; label: string }[] = [
  { id: 'like', emoji: '👍', label: 'Thumbs up' },
  { id: 'clap', emoji: '👏', label: 'Applause' },
  { id: 'wow', emoji: '😮', label: 'Wow' },
  { id: 'oops', emoji: '😅', label: 'Oops' },
  { id: 'gg', emoji: '🤝', label: 'Good game' },
  { id: 'heart', emoji: '❤️', label: 'Heart' },
  { id: 'fire', emoji: '🔥', label: 'Fire' },
  { id: 'think', emoji: '🤔', label: 'Thinking' },
];

export const PHRASES: readonly { id: PhraseId; text: string }[] = [
  { id: 'gl', text: 'Good luck!' },
  { id: 'hf', text: 'Have fun!' },
  { id: 'nm', text: 'Nice move!' },
  { id: 'wp', text: 'Well played!' },
  { id: 'gg', text: 'Good game!' },
  { id: 'ty', text: 'Thanks!' },
  { id: 'op', text: 'Oops, wrong click!' },
  { id: 'th', text: 'Thinking…' },
  { id: 'tt', text: 'Take your time' },
  { id: 'hm', text: 'Hmm, interesting!' },
];

const emojiMap = new Map<string, string>(EMOJIS.map((e) => [e.id, e.emoji]));
const phraseMap = new Map<string, string>(PHRASES.map((p) => [p.id, p.text]));

/** The picture for a reaction id, or null if it is not one of ours (anything unknown is ignored, never shown). */
export function emojiOf(id: unknown): string | null {
  return typeof id === 'string' ? (emojiMap.get(id) ?? null) : null;
}

/** The words for a phrase id, or null if it is not one of ours. */
export function phraseOf(id: unknown): string | null {
  return typeof id === 'string' ? (phraseMap.get(id) ?? null) : null;
}
