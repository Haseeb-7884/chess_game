import { Platform } from 'react-native';
import * as Linking from 'expo-linking';

const ROOM_CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;

export function isValidRoomCode(code: string): boolean {
  return ROOM_CODE_RE.test(code.trim().toUpperCase());
}

/** The link a friend opens (or scans as a QR code) to join a specific room. */
export function makeJoinLink(roomCode: string): string {
  const code = roomCode.trim().toUpperCase();
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/?join=${code}`;
  }
  return Linking.createURL('join', { queryParams: { code } });
}

/**
 * Pulls a room code out of an invite link, a scanned QR payload, or a bare code.
 * Understands chessverse://join?code=ABC123, exp://.../--/join?code=ABC123 and
 * https://host/?join=ABC123.
 */
export function parseJoinCode(input: string | null | undefined): string | null {
  if (!input) return null;
  const text = input.trim();
  if (isValidRoomCode(text)) return text.toUpperCase();

  try {
    const parsed = Linking.parse(text);
    const raw = parsed.queryParams?.code ?? parsed.queryParams?.join;
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (typeof value === 'string' && isValidRoomCode(value)) return value.trim().toUpperCase();
  } catch {
    // not a parseable URL - fall through
  }

  const match = text.match(/[?&](?:code|join)=([A-Za-z0-9]{6})/);
  if (match && isValidRoomCode(match[1])) return match[1].toUpperCase();
  return null;
}

/** Subscribes to invite links opened while the app is running, plus the one that launched it. */
export function listenForJoinLinks(onCode: (code: string) => void): () => void {
  Linking.getInitialURL()
    .then((url) => {
      const code = parseJoinCode(url);
      if (code) onCode(code);
    })
    .catch(() => {});
  const sub = Linking.addEventListener('url', ({ url }) => {
    const code = parseJoinCode(url);
    if (code) onCode(code);
  });
  return () => sub.remove();
}

// ---------------------------------------------------------------------------------------------
// Auth links: password-reset and email-confirmation links from Supabase emails. They carry the
// session in the URL (fragment or query) as access_token / refresh_token + type.
// ---------------------------------------------------------------------------------------------

export type AuthLink =
  | { kind: 'recovery'; accessToken: string; refreshToken: string }
  | { kind: 'session'; accessToken: string; refreshToken: string }
  | { kind: 'error'; message: string };

function urlParams(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const [beforeHash, hash = ''] = url.split('#');
  const query = beforeHash.includes('?') ? beforeHash.split('?')[1] : '';
  for (const part of [hash, query]) {
    for (const pair of part.split('&')) {
      if (!pair) continue;
      const eq = pair.indexOf('=');
      const key = eq >= 0 ? pair.slice(0, eq) : pair;
      const raw = eq >= 0 ? pair.slice(eq + 1) : '';
      try {
        if (key && !(key in out)) out[decodeURIComponent(key)] = decodeURIComponent(raw.replace(/\+/g, ' '));
      } catch {
        /* skip malformed pair */
      }
    }
  }
  return out;
}

export function parseAuthLink(url: string | null | undefined): AuthLink | null {
  if (!url) return null;
  const p = urlParams(url);
  if (p.error || p.error_code || p.error_description) {
    const expired = /expired|invalid/i.test(`${p.error_code ?? ''} ${p.error_description ?? ''}`);
    return {
      kind: 'error',
      message: expired
        ? 'That link has expired or was already used. Request a new one.'
        : p.error_description || 'That link could not be used.',
    };
  }
  if (p.access_token && p.refresh_token) {
    return p.type === 'recovery'
      ? { kind: 'recovery', accessToken: p.access_token, refreshToken: p.refresh_token }
      : { kind: 'session', accessToken: p.access_token, refreshToken: p.refresh_token };
  }
  return null;
}

/** Subscribes to reset / confirmation links opened while the app runs, plus the one that launched it. */
export function listenForAuthLinks(onLink: (link: AuthLink) => void): () => void {
  const handle = (url: string | null) => {
    const link = parseAuthLink(url);
    if (!link) return;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.history.replaceState({}, '', window.location.pathname); // never leave tokens in the address bar
    }
    onLink(link);
  };
  Linking.getInitialURL().then(handle).catch(() => {});
  const sub = Linking.addEventListener('url', ({ url }) => handle(url));
  return () => sub.remove();
}

/** Where Supabase should send the user after they tap the link in a reset email. */
export function passwordResetRedirect(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/`;
  return Linking.createURL('reset-password');
}
