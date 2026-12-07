// Hides swear words in typed messages ("sh1t" -> "****"). Runs on the RECEIVER's device, so it protects them even if
// the other player's app was modified. It is a courtesy, not a guarantee: the Report button is the real safety net.
//
// The word list is loaded the first time a typed message arrives, never at startup, and any failure just means the
// message is shown as it is (the other protections - opt-in, length limit, link removal, rate limits - still apply).
type Masker = (text: string) => string;

let masker: Masker | null | undefined;

function build(): Masker | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const o = require('obscenity') as typeof import('obscenity');
    const matcher = new o.RegExpMatcher({ ...o.englishDataset.build(), ...o.englishRecommendedTransformers });
    const censor = new o.TextCensor().setStrategy(o.asteriskCensorStrategy());
    return (text) => {
      const matches = matcher.getAllMatches(text, true);
      return matches.length ? censor.applyTo(text, matches) : text;
    };
  } catch {
    return null;
  }
}

/** Replaces swear words with asterisks. Never throws; returns the text unchanged if the filter cannot run. */
export function maskProfanity(text: string): string {
  if (masker === undefined) masker = build();
  if (!masker) return text;
  try {
    return masker(text);
  } catch {
    return text;
  }
}
