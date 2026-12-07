import { useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import { REPORT_REASONS, type ReportReason } from '../../lib/chat/report';
import { Icon } from '../Icon';
import { Tap } from '../Tap';
import { makeStyles, useTheme } from '../../lib/theme';

type MenuProps = {
  opponentName: string;
  typedSelf: boolean;
  muted: boolean;
  filterOn: boolean;
  canReport: boolean;
  onToggleTyped: () => void;
  onToggleMute: () => void;
  onToggleFilter: () => void;
  onReport: () => void;
  onClose: () => void;
};

export function ChatMenu({ opponentName, typedSelf, muted, filterOn, canReport, onToggleTyped, onToggleMute, onToggleFilter, onReport, onClose }: MenuProps) {
  const styles = useStyles();
  const item = (icon: 'chat' | 'eyeOff' | 'volumeOff' | 'volumeOn' | 'flag', label: string, onPress: () => void, testID: string) => (
    <Tap
      style={styles.item}
      onPress={() => {
        onPress();
      }}
      accessibilityRole="button"
      testID={testID}
    >
      <Icon name={icon} size={20} />
      <Text style={styles.itemText}>{label}</Text>
    </Tap>
  );
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Chat options</Text>
          <View style={styles.list}>
            {item('chat', typedSelf ? 'Turn off typed chat' : 'Turn on typed chat', () => { onToggleTyped(); onClose(); }, 'chat-menu-typed')}
            {item(filterOn ? 'eyeOff' : 'chat', filterOn ? 'Show swear words' : 'Hide swear words', () => { onToggleFilter(); onClose(); }, 'chat-menu-filter')}
            {item(muted ? 'volumeOn' : 'volumeOff', muted ? `Unblock ${opponentName}’s messages` : `Block ${opponentName}’s messages`, () => { onToggleMute(); onClose(); }, 'chat-menu-mute')}
            {canReport ? item('flag', `Report ${opponentName}`, onReport, 'chat-menu-report') : null}
          </View>
          <Tap style={styles.close} onPress={onClose} hitSlop={6} accessibilityRole="button" testID="chat-menu-close">
            <Text style={styles.closeText}>Close</Text>
          </Tap>
        </View>
      </View>
    </Modal>
  );
}

type ReportProps = { opponentName: string; onSubmit: (reason: ReportReason) => Promise<boolean>; onClose: () => void };

export function ReportDialog({ opponentName, onSubmit, onClose }: ReportProps) {
  const colors = useTheme();
  const styles = useStyles();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [phase, setPhase] = useState<'pick' | 'sending' | 'sent' | 'failed'>('pick');

  const send = async () => {
    if (!reason || phase === 'sending') return;
    setPhase('sending');
    const ok = await onSubmit(reason);
    setPhase(ok ? 'sent' : 'failed');
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {phase === 'sent' ? (
            <>
              <Icon name="check" size={34} color={colors.accentText} />
              <Text style={styles.title}>Report sent</Text>
              <Text style={styles.message} testID="chat-report-done">Thank you. We’ll take a look. You can also block {opponentName}’s messages from the chat options.</Text>
              <Tap style={styles.solid} onPress={onClose} accessibilityRole="button">
                <Text style={styles.solidText}>Done</Text>
              </Tap>
            </>
          ) : (
            <>
              <Text style={styles.title}>Report {opponentName}</Text>
              <Text style={styles.message}>What happened? We’ll see your reason and what they sent most recently.</Text>
              <View style={styles.list}>
                {REPORT_REASONS.map((r) => (
                  <Tap
                    key={r.id}
                    style={[styles.reason, reason === r.id && styles.reasonOn]}
                    onPress={() => setReason(r.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: reason === r.id }}
                    testID={`chat-report-${r.id}`}
                  >
                    <View style={[styles.radio, reason === r.id && styles.radioOn]} />
                    <Text style={styles.itemText}>{r.label}</Text>
                  </Tap>
                ))}
              </View>
              {phase === 'failed' ? <Text style={styles.error} testID="chat-report-failed">Couldn’t send the report. Check your connection and try again.</Text> : null}
              <View style={styles.row}>
                <Tap style={styles.outline} onPress={onClose} hitSlop={6} accessibilityRole="button">
                  <Text style={styles.outlineText}>Cancel</Text>
                </Tap>
                <Tap style={[styles.solid, (!reason || phase === 'sending') && styles.disabled]} disabled={!reason || phase === 'sending'} onPress={send} accessibilityRole="button" testID="chat-report-submit">
                  {phase === 'sending' ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.solidText}>Send report</Text>}
                </Tap>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingVertical: 22,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  title: { color: colors.text, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  message: { color: colors.inkText(0.75), fontSize: 14, lineHeight: 20, textAlign: 'center' },
  error: { color: colors.dl('#FF8A80', '#B91C1C'), fontSize: 13, textAlign: 'center' },
  list: { width: '100%', gap: 4, marginTop: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 12 },
  itemText: { color: colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  close: { width: '100%', borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingVertical: 13, alignItems: 'center', marginTop: 6 },
  closeText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  reason: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: 'transparent' },
  reasonOn: { backgroundColor: colors.gold(0.14), borderColor: colors.accent },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.ink(0.5) },
  radioOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  row: { flexDirection: 'row', gap: 10, marginTop: 8, width: '100%' },
  outline: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  outlineText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  solid: { flex: 1, backgroundColor: colors.accent, borderRadius: 14, paddingVertical: 13, alignItems: 'center', alignSelf: 'stretch', minHeight: 46, justifyContent: 'center' },
  solidText: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
  disabled: { opacity: 0.45 },
}));
