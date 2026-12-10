import { StyleSheet, Text, View } from 'react-native';
import { makeStyles, useTheme, useThemeControls } from '../lib/theme';
import { Icon } from './Icon';
import { Tap } from './Tap';

/** A round sun / moon button that flips between the light and the dark theme. */
export function ThemeIconButton({ size = 36 }: { size?: number }) {
  const colors = useTheme();
  const styles = useStyles();
  const { isDark, toggle } = useThemeControls();
  return (
    <Tap
      testID="theme-toggle"
      style={[styles.round, { width: size, height: size, borderRadius: size / 2 }]}
      onPress={toggle}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
    >
      <Icon name={isDark ? 'sun' : 'moon'} size={18} color={colors.text} />
    </Tap>
  );
}

/** "Appearance" card with a Light / Dark choice (Profile screen). */
export function AppearanceSwitch() {
  const colors = useTheme();
  const styles = useStyles();
  const { name, setName } = useThemeControls();
  const options = [
    { key: 'light', label: 'Light', icon: 'sun' },
    { key: 'dark', label: 'Dark', icon: 'moon' },
  ] as const;
  return (
    <View style={styles.card} testID="appearance-switch">
      <Text style={styles.cardTitle}>Appearance</Text>
      <View style={styles.segments} accessibilityRole="radiogroup">
        {options.map((o) => {
          const active = name === o.key;
          return (
            <Tap
              key={o.key}
              testID={`theme-${o.key}`}
              style={[styles.segment, active && styles.segmentActive]}
              onPress={() => setName(o.key)}
              hitSlop={{ top: 4, bottom: 4 }}
              pressScale={0.97}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              aria-checked={active}
              accessibilityLabel={`${o.label} theme`}
            >
              <Icon name={o.icon} size={16} color={active ? colors.onAccent : colors.text} />
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{o.label}</Text>
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    round: {
      backgroundColor: colors.ink(0.08),
      alignItems: 'center',
      justifyContent: 'center',
    },
    card: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 16,
      padding: 14,
      gap: 10,
      marginTop: 10,
      marginBottom: 10,
    },
    cardTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
    segments: { flexDirection: 'row', gap: 8 },
    segment: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 11,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.ink(0.05),
    },
    segmentActive: { backgroundColor: colors.accent, borderColor: colors.accent },
    segmentText: { color: colors.text, fontSize: 14, fontWeight: '700' },
    segmentTextActive: { color: colors.onAccent },
  })
);
