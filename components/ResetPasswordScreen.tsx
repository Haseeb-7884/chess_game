import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { boardTheme, edge } from '../constants/theme';
import { supabase } from '../lib/supabase';
import { Icon } from './Icon';
import { Tap } from './Tap';
import { makeStyles, useTheme } from '../lib/theme';

type Props = {
  /** 'recovery' = arrived from a reset-email link; 'settings' = changing it from Edit profile. */
  mode: 'recovery' | 'settings';
  onBack?: () => void;
  onDone: () => void;
  online: boolean;
};

export function ResetPasswordScreen({ mode, onBack, onDone, online }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    if (password.length < 6) {
      setError('Use at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords don’t match.');
      return;
    }
    if (!online) {
      setError('You’re offline — changing your password needs internet.');
      return;
    }
    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        {onBack && (
          <Tap onPress={onBack} hitSlop={12} style={styles.backButton} accessibilityLabel="Back">
            <Icon name="chevronLeft" size={18} />
          </Tap>
        )}
        <Text style={styles.title}>{mode === 'recovery' ? 'Set a new password' : 'Change password'}</Text>
      </View>
      {mode === 'recovery' && (
        <Text style={styles.sub}>You’re signed in with your reset link. Choose a new password to finish.</Text>
      )}
      <TextInput
        style={styles.input}
        placeholder="New password"
        placeholderTextColor={colors.inkText(0.4)}
        secureTextEntry
        autoCapitalize="none"
        value={password}
        onChangeText={setPassword}
      />
      <TextInput
        style={styles.input}
        placeholder="Repeat new password"
        placeholderTextColor={colors.inkText(0.4)}
        secureTextEntry
        autoCapitalize="none"
        value={confirm}
        onChangeText={setConfirm}
        onSubmitEditing={submit}
      />
      {error && <Text style={styles.error}>{error}</Text>}
      <Tap style={styles.button} onPress={submit} disabled={loading}>
        {loading ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.buttonText}>Update password</Text>}
      </Tap>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  container: { flex: 1, width: '100%', maxWidth: 440, alignSelf: 'center', paddingHorizontal: edge.screen, paddingTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 },
  backButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.text, fontSize: 21, fontWeight: '800' },
  sub: { color: colors.inkText(0.6), fontSize: 13, marginBottom: 18, lineHeight: 19 },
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
  error: { color: boardTheme.legalCaptureRing, fontSize: 13, marginBottom: 12 },
  button: {
    backgroundColor: colors.accent,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonText: { color: colors.onAccent, fontWeight: '800', fontSize: 16 },
}));
