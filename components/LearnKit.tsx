import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { edge } from '../constants/theme';
import { makeStyles, useTheme } from '../lib/theme';
import { useLayout } from '../lib/useLayout';
import { Icon } from './Icon';
import { Tap } from './Tap';

/** Small shared pieces of the Learn screens (header, progress bar, dots). */
export function LearnHeader({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.header}>
      {onBack && (
        <Tap onPress={onBack} hitSlop={12} style={styles.backButton} accessibilityLabel="Back">
          <Icon name="chevronLeft" size={18} />
        </Tap>
      )}
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      {right}
    </View>
  );
}

export function ProgressBar({ value, total, color }: { value: number; total: number; color?: string }) {
  const colors = useTheme();
  const styles = useStyles();
  const pct = total > 0 ? Math.min(1, value / total) : 0;
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${Math.round(pct * 100)}%`, backgroundColor: color ?? colors.accent }]} />
    </View>
  );
}

/** Difficulty dots (1–3). */
export function Dots({ n }: { n: number }) {
  const styles = useStyles();
  return (
    <View style={styles.dots}>
      {[1, 2, 3].map((i) => (
        <View key={i} style={[styles.dot, i <= n && styles.dotOn]} />
      ))}
    </View>
  );
}

const webPage = StyleSheet.create({ wide: { maxWidth: 1120 }, readable: { maxWidth: 760 }, button: { alignSelf: 'flex-start', paddingHorizontal: 26 } });

/** Learn screens' page column: 560 px on phones (unchanged), the full browser page (1120 px) in the browser. */
export function useLearnContainer(): StyleProp<ViewStyle> {
  const ls = useLearnStyles();
  const { shell } = useLayout();
  return shell ? [ls.container, webPage.wide] : ls.container;
}

/** Extra styles that only apply in the browser (undefined on phones, so nothing changes there). */
export function useLearnWeb() {
  const { shell, wide } = useLayout();
  return { shell, wide, readable: shell ? webPage.readable : undefined, button: shell ? webPage.button : undefined };
}

/** Shared look of the Learn screens' cards and buttons. Use as `const ls = useLearnStyles();`. */
export const useLearnStyles = makeStyles((colors) =>
  StyleSheet.create({
    container: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: edge.screen, paddingTop: 8 },
    scroll: { gap: 12, paddingBottom: 28 },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 16,
      padding: 14,
    },
    cardHover: { backgroundColor: colors.surfaceAlt, borderColor: colors.gold(0.45) },
    cardIcon: {
      width: 46,
      height: 46,
      borderRadius: 13,
      backgroundColor: colors.gold(0.14),
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardText: { flex: 1, gap: 3 },
    cardTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
    cardDesc: { color: colors.inkText(0.6), fontSize: 12.5, lineHeight: 17 },
    sectionLabel: { color: colors.accentText, fontSize: 11, fontWeight: '800', letterSpacing: 1.6, marginTop: 8 },
    primary: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      backgroundColor: colors.accent,
      paddingVertical: 15,
      borderRadius: 14,
    },
    primaryHover: { backgroundColor: '#E5B352' },
    primaryText: { color: colors.onAccent, fontWeight: '800', fontSize: 16 },
    secondary: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderWidth: 1.5,
      borderColor: colors.gold(0.55),
      backgroundColor: colors.gold(0.08),
      borderRadius: 12,
      paddingVertical: 11,
      paddingHorizontal: 14,
    },
    secondaryHover: { backgroundColor: colors.gold(0.16) },
    secondaryText: { color: colors.text, fontWeight: '800', fontSize: 14 },
    body: { color: colors.inkText(0.8), fontSize: 13.5, lineHeight: 19 },
    muted: { color: colors.inkText(0.55), fontSize: 12.5, lineHeight: 17 },
  })
);

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 },
    backButton: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.ink(0.08),
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { flex: 1, color: colors.text, fontSize: 21, fontWeight: '800' },
    track: { height: 6, borderRadius: 3, backgroundColor: colors.ink(0.1), overflow: 'hidden' },
    fill: { height: '100%', borderRadius: 3 },
    dots: { flexDirection: 'row', gap: 3 },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.ink(0.18) },
    dotOn: { backgroundColor: colors.accent },
  })
);
