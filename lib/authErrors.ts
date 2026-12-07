// Turns what Supabase Auth says into something a player can act on. The raw text is never lost: unknown
// messages are shown as they are.

export type AuthMode = 'signIn' | 'signUp' | 'forgot';

export const USERNAME_TAKEN = 'That username is already taken. Please choose another one.';
const CANT_REACH = 'Can’t reach the server. Check your internet connection and try again.';
export const EMAIL_EXISTS = 'An account with this email already exists. Sign in instead, or use “Forgot password?”.';

export function friendlyAuthError(err: unknown, mode: AuthMode): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const name = err instanceof Error ? err.name : '';
  const text = raw.toLowerCase();

  if (!raw) return 'Something went wrong. Please try again.';

  if (/failed to fetch|network request failed|networkerror|load failed|fetch failed|timed out|timeout/.test(text)) {
    return CANT_REACH;
  }
  if (/profiles_username|duplicate key/.test(text)) return USERNAME_TAKEN;
  if (/invalid login credentials/.test(text)) {
    return 'Wrong email or password. If you are new here, tap “Create an account”; if you forgot it, use “Forgot password?”.';
  }
  if (/email not confirmed/.test(text)) {
    return 'Your email isn’t confirmed yet. Open the confirmation link we emailed you, then sign in.';
  }
  if (/user already registered|already been registered/.test(text)) return EMAIL_EXISTS;
  if (/database error saving new user/.test(text)) {
    return 'We couldn’t finish creating your account. Try a different username, or try again in a moment.';
  }
  if (/database error querying schema/.test(text)) {
    return mode === 'signIn'
      ? 'The sign-in service had a hiccup. Please try again in a moment.'
      : 'The service had a hiccup. Please try again in a moment.';
  }
  if (/unable to validate email|invalid format/.test(text)) return 'That email address doesn’t look right.';
  if (/signups? not allowed|signup is disabled|signups are disabled/.test(text)) {
    return 'New sign-ups are switched off for this app right now.';
  }
  if (/rate limit|too many requests/.test(text)) return 'Too many tries. Please wait a minute and try again.';
  // supabase-js marks some server-side failures (5xx) as "retryable fetch" errors, so this check comes last: only
  // messages that were not recognised above end up here.
  if (name === 'AuthRetryableFetchError') return CANT_REACH;
  return raw;
}
