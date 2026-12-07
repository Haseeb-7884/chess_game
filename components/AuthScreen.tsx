import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type TextInputInstance,
} from 'react-native';
import { boardTheme } from '../constants/theme';
import { MIN_AGE, TERMS_VERSION, type LegalDocId } from '../constants/legal';
import { ChessMark } from './ChessMark';
import { Icon } from './Icon';
import { EMAIL_EXISTS, USERNAME_TAKEN, friendlyAuthError } from '../lib/authErrors';
import { passwordResetRedirect } from '../lib/links';
import { isUsernameTaken, validateUsername } from '../lib/profile';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { Tap } from './Tap';
import { makeStyles, useTheme } from '../lib/theme';

type Mode = 'signIn' | 'signUp' | 'forgot';

type Props = {
  /** Continue without an account: only Play vs Computer (and local history) is available. */
  onPlayOffline: () => void;
  /** Close the sign-in screen and go back to Home. */
  onBack?: () => void;
  online: boolean;
  /** Open the Privacy Policy / Terms / Community Rules on top of this screen (what was typed stays). */
  onOpenLegal: (doc: LegalDocId) => void;
};

export function AuthScreen({ onPlayOffline, onBack, online, onOpenLegal }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const [mode, setMode] = useState<Mode>('signIn');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  // Enter / the keyboard's Next key moves username -> email -> password and then submits (browsers and phones both).
  const { height: windowHeight } = useWindowDimensions();
  const logoSize = windowHeight < 700 ? 56 : 76;
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  async function handleSubmit() {
    if (loading) return;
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
        setError(friendlyAuthError(err, 'forgot'));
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
      // Google Play: people must accept the terms (and confirm their age) before they can create an account.
      if (!agreed) {
        setError(`Please confirm you are at least ${MIN_AGE} and accept the Terms of Use and Privacy Policy to create an account.`);
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'signUp') {
        // Check the name first. If it is taken, the database can only answer "Database error saving new user".
        if ((await isUsernameTaken(username)) === true) {
          setError(USERNAME_TAKEN);
          return;
        }
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              username: username.trim(),
              // A record of what was accepted and when (kept with the account).
              terms_version: TERMS_VERSION,
              terms_accepted_at: new Date().toISOString(),
              age_confirmed: MIN_AGE,
            },
          },
        });
        if (signUpError) throw signUpError;
        // For an address that already has an account Supabase pretends success (so nobody can probe for accounts)
        // but returns a user with no identities - and sends no email. Say what is really going on.
        if (signUpData.user && (signUpData.user.identities?.length ?? 1) === 0) {
          setError(EMAIL_EXISTS);
          return;
        }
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
      const message = err instanceof Error ? err.message : '';
      if (mode === 'signUp' && /database error saving new user/i.test(message)) {
        // The profile step inside Supabase failed. Most often the name was taken a moment ago.
        if ((await isUsernameTaken(username)) === true) {
          setError(USERNAME_TAKEN);
        } else {
          console.warn('Sign-up failed inside the database:', message);
          setError(
            __DEV__
              ? 'Sign-up failed inside the database. Run supabase/schema_signup_fix.sql in the Supabase SQL editor, then try again.'
              : friendlyAuthError(err, mode)
          );
        }
      } else {
        setError(friendlyAuthError(err, mode));
      }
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
      <ScrollView
        style={styles.scrollFill}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.logo} testID="auth-logo" accessibilityRole="image" accessibilityLabel="Chessverse logo">
          <ChessMark size={logoSize} />
        </View>
        <Text style={styles.title}>Chessverse</Text>
        <Text style={styles.subtitle}>
          {mode === 'signIn' ? 'Sign in to keep playing' : mode === 'signUp' ? 'Create your account' : 'Reset your password'}
        </Text>

        {!online && (
          <Text style={styles.offlineNotice}>
            You’re offline — signing in needs internet. You can still play Zeno below.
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
            placeholderTextColor={colors.inkText(0.4)}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            autoComplete="username"
            textContentType="username"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => emailRef.current?.focus()}
            value={username}
            onChangeText={setUsername}
          />
        )}

        <TextInput
          ref={emailRef}
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={colors.inkText(0.4)}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType={mode === 'forgot' ? 'go' : 'next'}
          submitBehavior={mode === 'forgot' ? 'blurAndSubmit' : 'submit'}
          onSubmitEditing={() => (mode === 'forgot' ? handleSubmit() : passwordRef.current?.focus())}
          value={email}
          onChangeText={setEmail}
        />

        {mode !== 'forgot' && (
          <TextInput
            ref={passwordRef}
            style={styles.input}
            placeholder="Password"
            placeholderTextColor={colors.inkText(0.4)}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
            textContentType={mode === 'signUp' ? 'newPassword' : 'password'}
            returnKeyType="go"
            onSubmitEditing={handleSubmit}
            value={password}
            onChangeText={setPassword}
          />
        )}

        {mode === 'signUp' && (
          <View style={styles.consent}>
            <Tap
              style={styles.consentRow}
              onPress={() => {
                setAgreed((a) => !a);
                setError(null);
              }}
              pressScale={0.99}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: agreed }}
              aria-checked={agreed}
              accessibilityLabel={`I am at least ${MIN_AGE} years old and I accept the Terms of Use, Community Rules and Privacy Policy`}
              testID="consent-check"
            >
              <View style={[styles.checkBox, agreed && styles.checkBoxOn]}>
                {agreed ? <Icon name="check" size={14} color={colors.onAccent} /> : null}
              </View>
              <Text style={styles.consentText}>
                I am at least {MIN_AGE} years old and I accept the Terms of Use, Community Rules and Privacy Policy.
              </Text>
            </Tap>
            <View style={styles.consentLinks}>
              {(
                [
                  ['terms', 'Terms of Use'],
                  ['rules', 'Community Rules'],
                  ['privacy', 'Privacy Policy'],
                ] as const
              ).map(([id, label]) => (
                <Tap key={id} onPress={() => onOpenLegal(id)} hitSlop={6} accessibilityRole="link" testID={`consent-link-${id}`}>
                  <Text style={styles.legalLink}>{label}</Text>
                </Tap>
              ))}
            </View>
          </View>
        )}

        {mode === 'signIn' && (
          <Tap
            onPress={() => {
              setMode('forgot');
              setError(null);
              setInfo(null);
            }}
            hitSlop={8}
            style={styles.forgotWrap}
          >
            <Text style={styles.forgotText}>Forgot password?</Text>
          </Tap>
        )}

        {info && <Text style={styles.info}>{info}</Text>}

        {error && <Text style={styles.error}>{error}</Text>}

        <Tap
          style={styles.submitButton}
          onPress={handleSubmit}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color={colors.onAccent} />
          ) : (
            <Text style={styles.submitButtonText}>
              {mode === 'signIn' ? 'Sign In' : mode === 'signUp' ? 'Create Account' : 'Send reset link'}
            </Text>
          )}
        </Tap>

        <Tap onPress={toggleMode}>
          <Text style={styles.switchText}>
            {mode === 'signIn' ? 'New here? Create an account' : mode === 'signUp' ? 'Already have an account? Sign in' : 'Back to sign in'}
          </Text>
        </Tap>

        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or</Text>
          <View style={styles.dividerLine} />
        </View>

        <Tap
          style={styles.offlineButton}
          onPress={onPlayOffline}
        >
          <Text style={styles.offlineButtonText}>Continue without an account</Text>
          <Text style={styles.offlineButtonSub}>Play with Zeno works offline</Text>
        </Tap>

        <View style={styles.legalRow}>
          {(
            [
              ['privacy', 'Privacy Policy'],
              ['terms', 'Terms of Use'],
              ['rules', 'Community Rules'],
            ] as const
          ).map(([id, label]) => (
            <Tap key={id} onPress={() => onOpenLegal(id)} hitSlop={8} accessibilityRole="link" testID={`auth-legal-${id}`}>
              <Text style={styles.legalLink}>{label}</Text>
            </Tap>
          ))}
        </View>
      </ScrollView>
      {/* Drawn after the scroll view so it sits on top and stays tappable. */}
      {onBack && (
        <Tap onPress={onBack} hitSlop={12} style={styles.backButton} accessibilityLabel="Back to Home">
          <Icon name="chevronLeft" size={18} />
        </Tap>
      )}
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  scrollFill: { flex: 1, width: '100%' },
  // The form is centred; on a short screen (or with the keyboard open) it scrolls instead of being cut off.
  scroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingTop: 56,
    paddingBottom: 56,
  },
  logo: { marginBottom: 14 },
  backButton: {
    position: 'absolute',
    zIndex: 2,
    top: 12,
    left: 16,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  consent: { width: '100%', marginBottom: 12 },
  consentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 4 },
  consentLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginLeft: 34, marginTop: 6 },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.ink(0.45),
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkBoxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  consentText: { flex: 1, color: colors.inkText(0.8), fontSize: 13, lineHeight: 19 },
  legalRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 18, marginTop: 24 },
  legalLink: { color: colors.accentText, fontSize: 12, fontWeight: '700' },
  forgotWrap: { alignSelf: 'flex-end', marginTop: -4, marginBottom: 14 },
  forgotText: { color: colors.accentText, fontSize: 13, fontWeight: '700' },
  title: {
    color: colors.text,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 6,
  },
  subtitle: {
    color: colors.inkText(0.6),
    fontSize: 14,
    marginBottom: 30,
  },
  input: {
    width: '100%',
    backgroundColor: colors.dl(colors.ink(0.08), '#FFFFFF'),
    borderWidth: 1,
    borderColor: colors.ink(0.18),
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    color: colors.text,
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
    color: colors.accentText,
    fontSize: 13,
    marginBottom: 12,
    textAlign: 'center',
  },
  configWarning: {
    color: colors.accentText,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 20,
    opacity: 0.85,
  },
  submitButton: {
    width: '100%',
    backgroundColor: colors.accent,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  submitButtonPressed: {
    opacity: 0.85,
  },
  submitButtonText: {
    color: colors.onAccent,
    fontWeight: '800',
    fontSize: 16,
  },
  switchText: {
    color: colors.inkText(0.55),
    fontSize: 13,
    marginTop: 20,
  },
  offlineNotice: {
    color: colors.text,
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
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.ink(0.14) },
  dividerText: { color: colors.inkText(0.6), fontSize: 12 },
  offlineButton: {
    width: '100%',
    borderWidth: 1.5,
    borderColor: colors.gold(0.55),
    backgroundColor: colors.gold(0.08),
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 2,
  },
  offlineButtonText: { color: colors.text, fontWeight: '800', fontSize: 15 },
  offlineButtonSub: { color: colors.successText, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
}));
