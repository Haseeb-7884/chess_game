import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { isPowerSaver } from './power';

// Probing costs a network request (and wakes the radio), so it is deliberately rare while we
// are online and stable, quicker while offline so we recover fast, and it stops entirely while
// the app is in the background.
const ONLINE_PROBE_MS = 30000;
const OFFLINE_PROBE_MS = 6000;
const TIMEOUT_MS = 4000;

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

async function probe(): Promise<boolean> {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  if (!supabaseUrl) return true; // nothing to probe against; assume the platform's own signal
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // Any HTTP answer (even 401) proves the backend is reachable; only a network failure means offline.
    await fetch(`${supabaseUrl}/auth/v1/health`, {
      headers: supabaseKey ? { apikey: supabaseKey } : undefined,
      signal: controller.signal,
    });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Whether the online backend is reachable right now. Optimistic (true) until the first probe
 * says otherwise; re-checks when the app returns to the foreground and on browser online/offline
 * events, otherwise on a slow timer (faster while offline). Used to keep "Play vs Computer"
 * available (and say so) when offline.
 */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  const onlineRef = useRef(true);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const apply = (ok: boolean) => {
      if (cancelled) return;
      onlineRef.current = ok;
      setOnline((prev) => (prev === ok ? prev : ok));
    };

    const schedule = () => {
      if (cancelled) return;
      if (timer) clearTimeout(timer);
      if (AppState.currentState === 'background') return; // nothing runs while backgrounded
      const base = onlineRef.current ? ONLINE_PROBE_MS : OFFLINE_PROBE_MS;
      timer = setTimeout(run, isPowerSaver() ? base * 2 : base);
    };

    const run = () => {
      probe().then((ok) => {
        apply(ok);
        schedule();
      });
    };

    run();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
      else if (state === 'background' && timer) clearTimeout(timer);
    });

    let removeWebListeners: (() => void) | undefined;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const goOnline = () => run();
      const goOffline = () => apply(false);
      window.addEventListener('online', goOnline);
      window.addEventListener('offline', goOffline);
      removeWebListeners = () => {
        window.removeEventListener('online', goOnline);
        window.removeEventListener('offline', goOffline);
      };
    }

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      appState.remove();
      removeWebListeners?.();
    };
  }, []);

  return online;
}
