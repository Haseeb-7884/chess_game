import { StyleSheet, Text, View } from 'react-native';
import { boardTheme } from '../constants/theme';

export type ClockInfo = { text: string; active: boolean; low: boolean };

type Props = {
  name: string;
  rating?: number | string | null;
  initial?: string;
  self?: boolean;
  clock?: ClockInfo | null;
  subtitle?: string;
  /** Hex colour of the avatar circle (the player's choice). */
  avatarColor?: string | null;
};

export function PlayerBar({ name, rating, initial, self = false, clock, subtitle, avatarColor }: Props) {
  const letter = (initial ?? name).trim().charAt(0).toUpperCase() || '?';
  return (
    <View style={styles.playerBar}>
      <View style={[styles.avatar, self && styles.avatarSelf, avatarColor ? { backgroundColor: avatarColor } : null]}>
        <Text style={styles.avatarText}>{letter}</Text>
      </View>
      <View style={styles.playerInfo}>
        <Text style={styles.playerName} numberOfLines={1}>
          {name}
        </Text>
        {rating !== undefined && rating !== null && <Text style={styles.playerRating}>({rating})</Text>}
        {subtitle && <Text style={styles.playerRating}>{subtitle}</Text>}
      </View>
      {clock && (
        <View style={[styles.clock, clock.active && styles.clockActive, clock.low && styles.clockLow]}>
          <Text style={[styles.clockText, clock.active && styles.clockTextActive]}>{clock.text}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  playerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: boardTheme.surface,
    borderWidth: 1,
    borderColor: boardTheme.surfaceBorder,
    borderRadius: 16,
    padding: 10,
    marginVertical: 4,
    gap: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: boardTheme.selected,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(240, 234, 214, 0.15)',
  },
  avatarSelf: { backgroundColor: '#E8C77A' },
  avatarText: { color: boardTheme.dark, fontWeight: '800', fontSize: 14 },
  playerInfo: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' },
  playerName: { color: boardTheme.light, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  playerRating: { color: boardTheme.light, opacity: 0.5, fontSize: 12 },
  clock: {
    backgroundColor: 'rgba(240, 234, 214, 0.06)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 7,
    minWidth: 62,
    alignItems: 'center',
  },
  clockActive: { backgroundColor: boardTheme.selected },
  clockLow: { backgroundColor: boardTheme.check },
  clockText: { color: boardTheme.light, fontWeight: '800', fontSize: 15 },
  clockTextActive: { color: boardTheme.dark },
});
