// The quick-reaction picker: eight emoji and ten preset phrases. Nothing here can be abused - every choice is a fixed id.
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { EMOJIS, PHRASES } from '../../lib/chat/catalog';
import { Tap } from '../Tap';
import { makeStyles } from '../../lib/theme';

type Props = {
  onEmoji: (id: string) => void;
  onPhrase: (id: string) => void;
  disabled?: boolean;
  /** Wrap the phrases over several lines (desktop) instead of one swipeable line (phones). */
  wrapPhrases?: boolean;
};

export function QuickPicker({ onEmoji, onPhrase, disabled = false, wrapPhrases = false }: Props) {
  const styles = useStyles();
  const chips = PHRASES.map((p) => (
    <Tap
      key={p.id}
      style={[styles.chip, disabled && styles.off]}
      disabled={disabled}
      onPress={() => onPhrase(p.id)}
      hitSlop={3}
      accessibilityRole="button"
      accessibilityLabel={`Send: ${p.text}`}
      testID={`chat-phrase-${p.id}`}
    >
      <Text style={styles.chipText}>{p.text}</Text>
    </Tap>
  ));
  return (
    <View style={styles.wrap}>
      <View style={styles.emojiRow}>
        {EMOJIS.map((e) => (
          <Tap
            key={e.id}
            style={[styles.emojiBtn, disabled && styles.off]}
            disabled={disabled}
            onPress={() => onEmoji(e.id)}
            hitSlop={2}
            accessibilityRole="button"
            accessibilityLabel={`Send reaction: ${e.label}`}
            testID={`chat-emoji-${e.id}`}
          >
            <Text style={styles.emoji}>{e.emoji}</Text>
          </Tap>
        ))}
      </View>
      {wrapPhrases ? (
        <View style={styles.chipsWrap}>{chips}</View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll} keyboardShouldPersistTaps="handled">
          {chips}
        </ScrollView>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  wrap: { width: '100%', gap: 8 },
  emojiRow: { flexDirection: 'row', alignItems: 'center' },
  emojiBtn: { flex: 1, minWidth: 0, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 24 },
  chipsScroll: { gap: 6, paddingRight: 4 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    backgroundColor: colors.ink(0.08),
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  off: { opacity: 0.4 },
}));
