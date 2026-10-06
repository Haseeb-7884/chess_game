import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { boardTheme } from '../constants/theme';
import { Icon } from './Icon';
import { passwordResetRedirect } from '../lib/links';
import { validateUsername } from '../lib/profile';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

type Mode = 'signIn' | 'signUp' | 'forgot';

type Props = {
  /** Continue without an account: only Play vs Computer (and local history) is available. */
  onPlayOffline: () => void;
  /** Close the sign-in screen and go back to Home. */
  onBack?: () => void;
  online: boolean;
};

export function AuthScreen({ onPlayOffline, onBack, online }: Props) {
  const [mode, setMode] = useState<Mode>('signIn');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleSubmit() {
    setError(null);
    setInfo(null);

    if (mode === 'forgot') {
      if (!email.trim()) {
        setError('Enter the email you signed up with.');
        return;
      }
      if (!online) {
        setError('You’re offline — sending a reset link needs internet.');
        return;
      }
      setLoading(true);
      try {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: passwordResetRedirect(),
        });
        if (resetError) throw resetError;
        // Same message whether or not the address has an account, so this can't be used to probe for accounts.
        setInfo(`If ${email.trim()} has an account, a reset link is on its way. Open it on this device.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not send the reset link.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    if (mode === 'signUp') {
      const problem = validateUsername(username);
      if (problem) {
        setError(problem);
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'signUp') {
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { username: username.trim() } },
        });
        if (signUpError) throw signUpError;
        if (!signUpData.session) {
          // Supabase's default project setting requires confirming the address by
          // email before a session is issued - signUp succeeds but doesn't sign the
          // user in yet in that case. Say so plainly instead of looking like nothing
          // happened. (Confirmations can be turned off in Supabase: Authentication ->
          // Sign In / Providers -> Email -> "Confirm email".)
          setInfo(`Account created. Check ${email.trim()} for a confirmation link, then sign in.`);
          setMode('signIn');
          setPassword('');
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong.';
      setError(message.includes('profiles_username_key') ? 'That username is already taken.' : message);
    } finally {
      setLoading(false);
    }
  }

  function toggleMode() {
    setMode((current) => (current === 'signIn' ? 'signUp' : 'signIn'));
    setError(null);
    setInfo(null);
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {onBack && (
        <Pressable onPress={onBack} hitSlop={12} style={styles.backButton} accessibilityLabel="Back to Home">
          <Icon name="chevronLeft" size={18} />
        </Pressable>
      )}
      <Text style={styles.title}>Chessverse</Text>
      <Text style={styles.subtitle}>
        {mode === 'signIn' ? 'Sign in to keep playing' : mode === 'signUp' ? 'Create your account' : 'Reset your password'}
      </Text>

      {!online && (
        <Text style={styles.offlineNotice}>
          You’re offline — signing in needs internet. You can still play the computer below.
        </Text>
      )}

      {!isSupabaseConfigured && (
        <Text style={styles.configWarning}>
          Supabase isn't configured yet. Add EXPO_PUBLIC_SUPABASE_URL and
          EXPO_PUBLIC_SUPABASE_ANON_KEY (or run `npx eas-cli integrations:supabase:connect`),
          then restart with `npx expo start -c`.
        </Text>
      )}

      {mode === 'signUp' && (
        <TextInput
          style={styles.input}
          placeholder="Username"
          placeholderTextColor="rgba(240,234,214,0.4)"
          autoCapitalize="none"
          value={username}
          onChangeText={setUsername}
        />
      )}

      <TextInput
        style={styles.input}
        placeholder="Email"
        placeholderTextColor="rgba(240,234,214,0.4)"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />

      {mode !== 'forgot' && (
        <TextInput
          style={styles.input}
          placeholder="Password"
          placeholderTextColor="rgba(240,234,214,0.4)"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
      )}

      {mode === 'signIn' && (
        <Pressable
          onPress={() => {
            setMode('forgot');
            setError(null);
            setInfo(null);
          }}
          hitSlop={8}
          style={styles.forgotWrap}
        >
          <Text style={styles.forgotText}>Forgot password?</Text>
        </Pressable>
      )}

      {info && <Text style={styles.info}>{info}</Text>}

      {error && <Text style={styles.error}>{error}</Text>}

      <Pressable
        style={({ pressed }) => [styles.submitButton, pressed && styles.submitButtonPressed]}
        onPress={handleSubmit}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color={boardTheme.dark} />
        ) : (
          <Text style={styles.submitButtonText}>
            {mode === 'signIn' ? 'Sign In' : mode === 'signUp' ? 'Create Account' : 'Send reset link'}
          </Text>
        )}
      </Pressable>

      <Pressable onPress={toggleMode}>
        <Text style={styles.switchText}>
          {mode === 'signIn' ? 'New here? Create an account' : mode === 'signUp' ? 'Already have an account? Sign in' : 'Back to sign in'}
        </Text>
      </Pressable>

      <View style={styles.divider}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>or</Text>
        <View style={styles.dividerLine} />
      </View>

      <Pressable
        style={({ pressed }) => [styles.offlineButton, pressed && styles.submitButtonPressed]}
        onPress={onPlayOffline}
      >
        <Text style={styles.offlineButtonText}>Continue without an account</Text>
        <Text style={styles.offlineButtonSub}>Play vs Computer works offline</Text>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  backButton: {
    position: 'absolute',
    top: 12,
    left: 16,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(240, 234, 214, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  forgotWrap: { alignSelf: 'flex-end', marginTop: -4, marginBottom: 14 },
  forgotText: { color: boardTheme.selected, fontSize: 13, fontWeight: '700' },
  title: {
    color: boardTheme.light,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 6,
  },
  subtitle: {
    color: boardTheme.light,
    opacity: 0.6,
    fontSize: 14,
    marginBottom: 30,
  },
  input: {
    width: '100%',
    backgroundColor: 'rgba(240,234,214,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(240,234,214,0.18)',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    color: boardTheme.light,
    fontSize: 15,
    marginBottom: 12,
  },
  error: {
    color: boardTheme.legalCaptureRing,
    fontSize: 13,
    marginBottom: 12,
    textAlign: 'center',
  },
  info: {
    color: boardTheme.selected,
    fontSize: 13,
    marginBottom: 12,
    textAlign: 'center',
  },
  configWarning: {
    color: boardTheme.selected,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 20,
    opacity: 0.85,
  },
  submitButton: {
    width: '100%',
    backgroundColor: boardTheme.selected,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  submitButtonPressed: {
    opacity: 0.85,
  },
  submitButtonText: {
    color: boardTheme.dark,
    fontWeight: '800',
    fontSize: 16,
  },
  switchText: {
    color: boardTheme.light,
    opacity: 0.55,
    fontSize: 13,
    marginTop: 20,
  },
  offlineNotice: {
    color: boardTheme.light,
    backgroundColor: 'rgba(220, 38, 38, 0.16)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 18,
    overflow: 'hidden',
  },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%', marginTop: 26, marginBottom: 18 },
  dividerLine: { flex: 1, height: 1, backgroundColor: 'rgba(240,234,214,0.14)' },
  dividerText: { color: boardTheme.light, opacity: 0.4, fontSize: 12 },
  offlineButton: {
    width: '100%',
    borderWidth: 1.5,
    borderColor: 'rgba(217, 164, 65, 0.55)',
    backgroundColor: 'rgba(217, 164, 65, 0.08)',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 2,
  },
  offlineButtonText: { color: boardTheme.light, fontWeight: '800', fontSize: 15 },
  offlineButtonSub: { color: '#4ADE80', fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
});
