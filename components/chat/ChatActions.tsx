// The two buttons added to the game's action row (next to Resign / Draw): React (quick picker) and Chat (messages).
import { StyleSheet, Text, View } from 'react-native';
import { boardTheme } from '../../constants/theme';
import { Icon } from '../Icon';
import { Tap } from '../Tap';
import { makeStyles, useTheme } from '../../lib/theme';

type Props = { open: boolean; onPress: () => void };

export function ReactActionButton({ open, onPress }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  return (
    <Tap style={styles.action} onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={open ? 'Hide quick reactions' : 'Show quick reactions'} testID="chat-react-button">
      <View style={[styles.box, open && styles.boxOpen]}>
        <Icon name="smile" size={20} color={open ? colors.onAccent : colors.text} />
      </View>
      <Text style={styles.text}>React</Text>
    </Tap>
  );
}

export function ChatActionButton({ open, unread, onPress }: Props & { unread: number }) {
  const colors = useTheme();
  const styles = useStyles();
  return (
    <Tap
      style={styles.action}
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={unread ? `Chat, ${unread} new` : open ? 'Close chat' : 'Open chat'}
      testID="chat-open-button"
    >
      <View style={[styles.box, open && styles.boxOpen]}>
        <Icon name="chat" size={20} color={open ? colors.onAccent : colors.text} />
        {unread > 0 && !open ? (
          <View style={styles.badge} testID="chat-unread-badge">
            <Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.text}>Chat</Text>
    </Tap>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  action: { alignItems: 'center', gap: 6 },
  box: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOpen: { backgroundColor: colors.accent },
  text: { color: colors.text, fontSize: 12, fontWeight: '600' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: boardTheme.check,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bg,
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
}));
