import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { edge } from '../constants/theme';
import { getLegalDoc } from '../constants/legal';
import { deleteMyAccount } from '../lib/account';
import { makeStyles, useTheme } from '../lib/theme';
import { Icon } from './Icon';
import { Tap } from './Tap';

type Props = {
  username: string;
  online: boolean;
  onBack: () => void;
  /** Called after the account is gone and this device is signed out. */
  onDeleted: () => void;
};

/** Delete account: says what happens, asks to type the username, then deletes. Reached from About & legal and Edit profile. */
export function DeleteAccountScreen({ username, online, onBack, onDeleted }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const doc = getLegalDoc('deletion');
  const sections = doc.sections.filter((s) => s.title === 'What is deleted' || s.title === 'What stays');
  const matches = typed.trim().toLowerCase() === username.trim().toLowerCase() && username.trim().length > 0;

  async function confirm() {
    if (!matches || busy) return;
    if (!online) {
      setError('You’re offline — deleting your account needs internet.');
      return;
    }
    setError(null);
    setBusy(true);
    const result = await deleteMyAccount();
    setBusy(false);
    if (result.ok) onDeleted();
    else setError(result.message);
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <Tap onPress={onBack} hitSlop={12} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Back" testID="delete-back">
          <Icon name="chevronLeft" size={18} />
        </Tap>
        <Text style={styles.title} accessibilityRole="header">
          Delete account
        </Text>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.warning}>
          <Icon name="flag" color={colors.dl('#FF8A80', '#B91C1C')} size={20} />
          <Text style={styles.warningText}>This permanently deletes your Chessverse account and cannot be undone.</Text>
        </View>

        {sections.map((s) => (
          <View key={s.title} style={styles.section}>
            <Text style={styles.heading}>{s.title}</Text>
            {s.body?.map((p, i) => (
              <Text key={`p${i}`} style={styles.para}>
                {p}
              </Text>
            ))}
            {s.list?.map((item, i) => (
              <View key={`l${i}`} style={styles.bulletRow}>
                <Text style={styles.bullet}>•</Text>
                <Text style={styles.bulletText}>{item}</Text>
              </View>
            ))}
          </View>
        ))}

        <Text style={styles.label}>
          Type your username <Text style={styles.name}>{username}</Text> to confirm
        </Text>
        <TextInput
          style={styles.input}
          value={typed}
          onChangeText={(t) => {
            setTyped(t);
            setError(null);
          }}
          placeholder="Username"
          placeholderTextColor={colors.inkText(0.4)}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          testID="delete-confirm-input"
          onSubmitEditing={confirm}
        />

        {error ? (
          <Text style={styles.error} testID="delete-error">
            {error}
          </Text>
        ) : null}

        <Tap
          style={[styles.deleteButton, (!matches || busy) && styles.disabled]}
          disabled={!matches || busy}
          onPress={confirm}
          accessibilityRole="button"
          accessibilityState={{ disabled: !matches || busy }}
          testID="delete-confirm"
        >
          {busy ? <ActivityIndicator color={'#FFFFFF'} /> : <Text style={styles.deleteText}>Delete my account</Text>}
        </Tap>
        <Tap style={styles.cancel} onPress={onBack} accessibilityRole="button" testID="delete-cancel">
          <Text style={styles.cancelText}>Keep my account</Text>
        </Tap>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    container: { flex: 1, paddingHorizontal: edge.screen, paddingTop: 8 },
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
    scroll: { flex: 1 },
    content: { paddingBottom: 32 },
    warning: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderWidth: 1,
      borderColor: colors.dl('#FF8A80', '#B91C1C'),
      borderRadius: 14,
      padding: 14,
      backgroundColor: colors.surface,
    },
    warningText: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '700', lineHeight: 20 },
    section: { marginTop: 18 },
    heading: { color: colors.text, fontSize: 16, fontWeight: '800', marginBottom: 6 },
    para: { color: colors.inkText(0.85), fontSize: 14, lineHeight: 21, marginBottom: 6 },
    bulletRow: { flexDirection: 'row', gap: 10, marginBottom: 5 },
    bullet: { color: colors.accentText, fontSize: 14, lineHeight: 21, fontWeight: '800' },
    bulletText: { flex: 1, color: colors.inkText(0.85), fontSize: 14, lineHeight: 21 },
    label: { color: colors.text, fontSize: 14, fontWeight: '600', marginTop: 24, marginBottom: 8, lineHeight: 20 },
    name: { fontWeight: '800' },
    input: {
      backgroundColor: colors.dl(colors.ink(0.08), '#FFFFFF'),
      borderWidth: 1,
      borderColor: colors.ink(0.18),
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 13,
      color: colors.text,
      fontSize: 15,
    },
    error: { color: colors.dl('#FF8A80', '#B91C1C'), fontSize: 13, marginTop: 12, textAlign: 'center', lineHeight: 19 },
    deleteButton: {
      backgroundColor: colors.dl('#DC2626', '#B91C1C'),
      borderRadius: 14,
      paddingVertical: 15,
      alignItems: 'center',
      marginTop: 16,
    },
    deleteText: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
    disabled: { opacity: 0.4 },
    cancel: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: 10,
    },
    cancelText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  })
);
