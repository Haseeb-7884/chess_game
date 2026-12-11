import 'react-native-get-random-values';
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import { createFetchWithTimeout } from './netFetch';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
// Supabase's newer dashboards/CLI integrations issue a "publishable key" instead of
// the legacy "anon key" name - accept either so .env, .env.local, and the EAS
// "Connect Supabase" integration all work without renaming anything.
const supabaseAnonKey =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

if (!isSupabaseConfigured) {
  console.warn(
    'Supabase is not configured yet. Create a .env file at the project root with ' +
      'EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (see .env.example), ' +
      'then restart Metro with npx expo start -c.'
  );
}

// Fall back to a syntactically valid placeholder so createClient never throws at
// startup when .env hasn't been set up yet. Auth calls will simply fail until the
// real values are provided - the app stays usable instead of crashing on boot.
export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key',
  {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    // Every request gets a time limit, so a stalled connection fails and is retried instead of hanging (lib/netFetch.ts).
    global: { fetch: createFetchWithTimeout() },
  }
);

// Token auto-refresh runs on a timer; there is no point in doing it (and waking the radio) while the app
// is in the background. Start it when the app is active, stop it otherwise (Supabase's React Native guidance).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
