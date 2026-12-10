import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import { makeStyles } from '../lib/theme';
import { useLayout } from '../lib/useLayout';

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
  /** Replaces the letter in the avatar (used for Zeno's mark). */
  avatar?: ReactNode;
};

export function PlayerBar({ name, rating, initial, self = false, clock, subtitle, avatarColor, avatar }: Props) {
  const styles = useStyles();
  const { compact } = useLayout();
  const letter = (initial ?? name).trim().charAt(0).toUpperCase() || '?';
  return (
    <View style={[styles.playerBar, compact && styles.playerBarCompact]}>
      <View style={[styles.avatar, compact && styles.avatarCompact, self && styles.avatarSelf, avatarColor ? { backgroundColor: avatarColor } : null]}>
        {avatar ?? <Text style={styles.avatarText}>{letter}</Text>}
      </View>
      <View style={styles.playerInfo}>
        <Text style={styles.playerName} numberOfLines={1}>
          {name}
        </Text>
        {rating !== undefined && rating !== null && <Text style={styles.playerRating}>({rating})</Text>}
        {subtitle && <Text style={styles.playerRating}>{subtitle}</Text>}
      </View>
      {clock && (
        <View style={[styles.clock, compact && styles.clockCompact, clock.active && styles.clockActive, clock.low && styles.clockLow]}>
          <Text style={[styles.clockText, clock.active && styles.clockTextActive]}>{clock.text}</Text>
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  playerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 10,
    marginVertical: 4,
    gap: 12,
  },
  playerBarCompact: { padding: 7, marginVertical: 3 },
  avatarCompact: { width: 34, height: 34, borderRadius: 17 },
  clockCompact: { paddingVertical: 5 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.ink(0.15),
  },
  avatarSelf: { backgroundColor: '#E8C77A' },
  avatarText: { color: colors.onAccent, fontWeight: '800', fontSize: 14 },
  playerInfo: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' },
  playerName: { color: colors.text, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  playerRating: { color: colors.inkText(0.5), fontSize: 12 },
  clock: {
    backgroundColor: colors.ink(0.06),
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 7,
    minWidth: 62,
    alignItems: 'center',
  },
  clockActive: { backgroundColor: colors.accent },
  clockLow: { backgroundColor: boardTheme.check },
  clockText: { color: colors.text, fontWeight: '800', fontSize: 15 },
  clockTextActive: { color: colors.onAccent },
}));
