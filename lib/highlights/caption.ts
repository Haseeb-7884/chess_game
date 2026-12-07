// Text that goes with a shared highlight: the caption, the tagged link and the "open WhatsApp / X" addresses.
// Pure functions (no React Native) so they are unit-tested in Node.

export type ShareTarget = 'system' | 'whatsapp' | 'x' | 'copy' | 'download';

/** "CHECKMATE!" -> "Checkmate!", "MOVE 17" -> "Move 17". */
export function sentenceCase(text: string): string {
  const t = (text ?? '').trim().toLowerCase();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

/** Adds ?utm_source=share&utm_medium=<where>&utm_campaign=highlight so visits from shared cards can be told apart. */
export function taggedLink(base: string | null | undefined, medium: ShareTarget): string | null {
  const root = (base ?? '').trim();
  if (!/^https?:\/\//i.test(root)) return null;
  const tags = `utm_source=share&utm_medium=${medium}&utm_campaign=highlight`;
  try {
    const url = new URL(root);
    url.searchParams.set('utm_source', 'share');
    url.searchParams.set('utm_medium', medium);
    url.searchParams.set('utm_campaign', 'highlight');
    return url.toString();
  } catch {
    return `${root}${root.includes('?') ? '&' : '?'}${tags}`;
  }
}

/** "play.chessverse.app" for the card footer; nothing for a local development address. */
export function displayHost(base: string | null | undefined): string | undefined {
  const root = (base ?? '').trim();
  const m = root.match(/^https?:\/\/([^/?#]+)/i);
  if (!m) return undefined;
  const host = m[1].toLowerCase();
  if (/^(localhost|127\.|10\.|192\.168\.|\[::1\])/.test(host) || host.endsWith('.local') || host.endsWith('.localhost')) return undefined;
  return host.replace(/^www\./, '');
}

/** The sentence that goes with the picture (and the link, when there is one). */
export function captionFor(moment: { headline: string; detail: string }, link: string | null): string {
  const head = sentenceCase(moment.headline);
  const detail = (moment.detail ?? '').trim();
  const body = `${head}${detail ? ` (${detail})` : ''} Think you can beat me on Chessverse?`;
  return link ? `${body} ${link}` : body;
}

export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** X's post composer (documented web intent). The link goes in its own parameter so X can shorten it. */
export function xUrl(moment: { headline: string; detail: string }, link: string | null): string {
  const text = captionFor(moment, null);
  const params = [`text=${encodeURIComponent(text)}`, 'hashtags=chess'];
  if (link) params.push(`url=${encodeURIComponent(link)}`);
  return `https://x.com/intent/tweet?${params.join('&')}`;
}

export function fileNameFor(moment: { kind: string; ply: number }, format: string): string {
  return `chessverse-${moment.kind}-move${Math.ceil(moment.ply / 2)}-${format}.png`;
}
