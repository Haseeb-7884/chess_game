// Asks our small server function for a short-lived room pass. The function checks that the caller really is one of the
// two players of that live game, then signs a LiveKit token. This is the only backend call the media feature makes: no
// table is written, no media or chat is stored anywhere, and the video / voice itself travels over LiveKit's own
// WebRTC servers - never through Supabase.
import { supabase } from '../supabase';
import { TokenError, type TokenResult } from './types';

const baseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Does the server answer at all? Any reply counts, even an error: it proves the connection works. */
async function serverAnswers(): Promise<boolean> {
  try {
    const { error } = await supabase.rpc('server_time');
    return !error || Boolean((error as { code?: string }).code);
  } catch {
    return false;
  }
}

export async function fetchMediaToken(gameId: string, signal: AbortSignal): Promise<TokenResult> {
  if (!baseUrl) throw new TokenError('Backend not configured', 404, false);
  const { data } = await supabase.auth.getSession();
  const jwt = data.session?.access_token;
  if (!jwt) throw new TokenError('Not signed in', 401, false);

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/functions/v1/media-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwt}`,
        ...(anonKey ? { apikey: anonKey } : null),
      },
      body: JSON.stringify({ gameId }),
      signal,
    });
  } catch (e) {
    // A browser reports a function that is not deployed (404 without CORS headers) exactly like a lost connection.
    // If the server answers a plain request, the connection is fine and the function is simply not there:
    // voice & video is not set up, so say that (and stop retrying) instead of "reconnecting" for ever.
    if (!signal.aborted && (await serverAnswers())) throw new TokenError('Voice & video is not set up', 404, false);
    // Offline, DNS, aborted: worth another try later (the session decides when).
    throw new TokenError(e instanceof Error ? e.message : 'Network error', 0, true);
  }

  if (!res.ok) {
    // 501 = the server says voice & video is not set up: retrying cannot help.
    const retryable = res.status === 408 || res.status === 429 || (res.status >= 500 && res.status !== 501);
    throw new TokenError(`Token request failed (${res.status})`, res.status, retryable);
  }
  let body: { token?: unknown; url?: unknown };
  try {
    body = await res.json();
  } catch {
    throw new TokenError('Bad token response', 502, true);
  }
  if (typeof body.token !== 'string' || typeof body.url !== 'string' || !/^wss?:\/\//.test(body.url)) {
    throw new TokenError('Bad token response', 502, false);
  }
  return { token: body.token, url: body.url };
}
