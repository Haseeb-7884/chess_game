// The quick-reaction tray that pops up over the board when you tap "React". One tap sends a reaction or a phrase and
// closes it again.
import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '../Icon';
import { Tap } from '../Tap';
import { QuickPicker } from './QuickPicker';
import { makeStyles, useTheme } from '../../lib/theme';

type Props = {
  onEmoji: (id: string) => void;
  onPhrase: (id: string) => void;
  onClose: () => void;
  onMore: () => void;
  wide: boolean;
  /** The chat is not connected yet: the buttons wait instead of sending into nothing. */
  waiting: boolean;
  notice: string | null;
};

export function ReactionTray({ onEmoji, onPhrase, onClose, onMore, wide, waiting, notice }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.tray} testID="chat-tray">
      <QuickPicker onEmoji={onEmoji} onPhrase={onPhrase} disabled={waiting} wrapPhrases={wide} />
      <View style={styles.footer}>
        <Text style={styles.note} numberOfLines={1} accessibilityLiveRegion="polite" testID="chat-tray-note">
          {notice ?? (waiting ? 'Connecting… reactions will work in a moment.' : 'Tap one to send it.')}
        </Text>
        <Tap style={styles.more} onPress={onMore} hitSlop={6} accessibilityRole="button" testID="chat-tray-more">
          <Icon name="chat" size={14} color={colors.accentText} />
          <Text style={styles.moreText}>Chat</Text>
        </Tap>
        <Tap style={styles.close} onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close reactions" testID="chat-tray-close">
          <Icon name="close" size={14} />
        </Tap>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  tray: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: '100%',
    marginBottom: 6,
    padding: 10,
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 14,
  },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  note: { flex: 1, color: colors.inkText(0.6), fontSize: 11 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4, paddingHorizontal: 8 },
  moreText: { color: colors.accentText, fontSize: 12, fontWeight: '800' },
  close: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.ink(0.08), alignItems: 'center', justifyContent: 'center' },
}));
