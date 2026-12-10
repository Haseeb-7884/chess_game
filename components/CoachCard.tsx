import { StyleSheet, Text, View } from 'react-native';
import { ENGINE_NAME } from '../lib/brand';
import type { Verdict } from '../lib/coach';
import { Tap } from './Tap';
import { ZenoAvatar } from './ZenoAvatar';
import { makeStyles, useTheme } from '../lib/theme';
import type { Palette } from '../constants/theme';

export type Feedback = { verdict: Verdict; headline: string; detail: string };

type Props = {
  /** What Zeno thinks of the player's last move. */
  feedback?: Feedback | null;
  /** What Zeno says about the move it just played. */
  zenoLine?: string | null;
  /** A hint the player asked for. */
  hint?: string | null;
  /** Shows "Take back" when the last move was a mistake. */
  onTakeBack?: (() => void) | null;
  enabled: boolean;
  onToggle: () => void;
};

function verdictColor(colors: Palette, verdict: Verdict): string {
  switch (verdict) {
    case 'best':
    case 'good':
      return colors.dl('#2F9E44', '#15803D');
    case 'inaccuracy':
      return colors.accentText;
    case 'mistake':
      return colors.dl('#E8590C', '#C2410C');
    default:
      return colors.dl('#DC2626', '#B91C1C');
  }
}

/** Zeno's speech area under the board: feedback on your move, what Zeno played and why, hints. */
export function CoachCard({ feedback, zenoLine, hint, onTakeBack, enabled, onToggle }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  if (!enabled) {
    return (
      <Tap style={styles.offRow} onPress={onToggle} hitSlop={8}>
        <ZenoAvatar size={22} />
        <Text style={styles.offText}>{ENGINE_NAME}’s coaching is off. Tap to turn it on.</Text>
      </Tap>
    );
  }
  const empty = !feedback && !zenoLine && !hint;
  return (
    <View style={styles.card}>
      <ZenoAvatar size={34} />
      <View style={styles.body}>
        {hint && <Text style={styles.hint}>Hint: {hint}</Text>}
        {feedback && (
          <Text style={styles.line} numberOfLines={4}>
            <Text style={[styles.headline, { color: verdictColor(colors, feedback.verdict) }]}>{feedback.headline} </Text>
            {feedback.detail}
          </Text>
        )}
        {zenoLine && (
          <Text style={[styles.line, styles.zeno]} numberOfLines={3}>
            {zenoLine}
          </Text>
        )}
        {empty && <Text style={styles.line}>I’m {ENGINE_NAME}. I’ll explain my moves and tell you how yours are going. Tap Hint if you’re stuck.</Text>}
        <View style={styles.actions}>
          {onTakeBack && (
            <Tap style={styles.chip} onPress={onTakeBack} hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}>
              <Text style={styles.chipText}>Take back</Text>
            </Tap>
          )}
          <Tap style={styles.chipQuiet} onPress={onToggle} hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }} accessibilityLabel="Coach: on. Tap to turn off.">
            <Text style={styles.chipQuietText}>Coach: on</Text>
          </Tap>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 10,
    marginTop: 6,
    minHeight: 86,
  },
  body: { flex: 1, gap: 3 },
  line: { color: colors.inkText(0.92), fontSize: 12.5, lineHeight: 17 },
  zeno: { opacity: 0.7 },
  headline: { fontWeight: '800' },
  hint: { color: colors.dl('#7FD18B', '#15803D'), fontSize: 12.5, fontWeight: '700', lineHeight: 17 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 2 },
  chip: { backgroundColor: colors.accent, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  chipText: { color: colors.onAccent, fontWeight: '800', fontSize: 11.5 },
  chipQuiet: { backgroundColor: colors.ink(0.08), borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipQuietText: { color: colors.inkText(0.7), fontSize: 11, fontWeight: '600' },
  offRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, opacity: 0.8 },
  offText: { color: colors.text, fontSize: 12 },
}));
