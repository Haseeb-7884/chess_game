// The legal texts (Privacy Policy, Terms of Use, Community Rules, account deletion, credits) live in legal.json, which
// is the single source of truth: the in-app screens read it here, and tools/legal/generate.js turns the same file into
// the public web pages in public/ (privacy.html, terms.html ...) that Google Play asks for.
//
// To change a name, the support address, the minimum age or any wording: edit legal.json, then run
//   npm run build:legal
import legal from './legal.json';

export type LegalDocId = 'privacy' | 'terms' | 'rules' | 'deletion' | 'credits';

export type LegalSection = { title: string; body?: string[]; list?: string[] };
export type LegalDoc = { id: LegalDocId; title: string; intro: string; sections: LegalSection[] };

export const LEGAL_META = legal.meta;
export const MIN_AGE: number = legal.meta.minAge;
/** Saved with each new account so there is a record of which version of the terms was accepted. */
export const TERMS_VERSION: string = legal.meta.version;

const TOKENS: Record<string, string> = {
  APP: legal.meta.appName,
  DEV: legal.meta.developer,
  EMAIL: legal.meta.supportEmail,
  MINAGE: String(legal.meta.minAge),
  UPDATED: legal.meta.updated,
};

/** Fills {{APP}}, {{DEV}}, {{EMAIL}}, {{MINAGE}} in a piece of text. */
export function fill(text: string): string {
  return text.replace(/\{\{([A-Z]+)\}\}/g, (whole, key: string) => TOKENS[key] ?? whole);
}

type RawDoc = { title: string; intro: string; sections: LegalSection[] };

export function getLegalDoc(id: LegalDocId): LegalDoc {
  const raw = (legal.docs as Record<string, RawDoc>)[id];
  return {
    id,
    title: fill(raw.title),
    intro: fill(raw.intro),
    sections: raw.sections.map((s) => ({
      title: fill(s.title),
      body: s.body?.map(fill),
      list: s.list?.map(fill),
    })),
  };
}

export const LEGAL_DOC_IDS: LegalDocId[] = ['privacy', 'terms', 'rules', 'deletion', 'credits'];

export const supportMailto = `mailto:${legal.meta.supportEmail}?subject=${encodeURIComponent(`${legal.meta.appName} support`)}`;
