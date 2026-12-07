// Keeps offensive words out of usernames (other players see them). Same word list as the chat filter (lib/chat/filter.ts).
// It is a courtesy check on the device that creates or renames the account, not a guarantee: reports are the safety net.
type Check = (text: string) => boolean;

let check: Check | null | undefined;

function build(): Check | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const o = require('obscenity') as typeof import('obscenity');
    const matcher = new o.RegExpMatcher({ ...o.englishDataset.build(), ...o.englishRecommendedTransformers });
    return (text) => matcher.hasMatch(text);
  } catch {
    return null;
  }
}

/** True when the name contains an offensive word, also when it is split with dots, dashes or underscores ("f_u_c_k"). */
export function isOffensiveName(name: string): boolean {
  if (check === undefined) check = build();
  if (!check) return false;
  try {
    const plain = name.trim();
    const joined = plain.replace(/[._-]+/g, '');
    const spaced = plain.replace(/[._-]+/g, ' ');
    const noDigits = joined.replace(/[0-9]+/g, ''); // "whore99" -> "whore"
    return check(plain) || check(joined) || check(spaced) || (noDigits.length >= 3 && check(noDigits));
  } catch {
    return false;
  }
}
