import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import { countryName, flagEmoji } from '../lib/countries';
import { fetchMyGames, outcomeFor } from '../lib/history';
import { Icon } from './Icon';
import { Tap } from './Tap';

type Props = {
  /** Omit on a tab root. */
  onBack?: () => void;
  onSignOut: () => void;
  onHistory: () => void;
  displayName: string;
  email?: string;
  rating: number;
  /** Not signed in: show a sign-in call to action instead of account details. */
  guest?: boolean;
  onSignIn?: () => void;
  userId?: string;
  online?: boolean;
  country?: string | null;
  avatarColor?: string | null;
  onEditProfile?: () => void;
};

type Stats = { played: number; won: number; drawn: number; lost: number };

export function ProfileScreen({
  onBack,
  onSignOut,
  onHistory,
  displayName,
  email,
  rating,
  guest = false,
  onSignIn,
  userId,
  online = true,
  country,
  avatarColor,
  onEditProfile,
}: Props) {
  const initial = (displayName || 'U').charAt(0).toUpperCase();
  const [stats, setStats] = useState<Stats | null>(null);

  // Career record from the player's finished online games.
  useEffect(() => {
    if (guest || !userId || !online) return;
    let cancelled = false;
    fetchMyGames(userId, 200)
      .then((games) => {
        if (cancelled) return;
        const next: Stats = { played: 0, won: 0, drawn: 0, lost: 0 };
        for (const g of games) {
          if (g.status !== 'completed' || !g.result) continue;
          const { outcome } = outcomeFor(g, g.white_id === userId ? 'w' : 'b');
          next.played += 1;
          if (outcome === 'won') next.won += 1;
          else if (outcome === 'draw') next.drawn += 1;
          else next.lost += 1;
        }
        setStats(next);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [guest, userId, online]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        {onBack && (
          <Pressable onPress={onBack} hitSlop={12} style={styles.backButton}>
            <Icon name="chevronLeft" size={18} />
          </Pressable>
        )}
        <Text style={styles.title}>Profile</Text>
      </View>

      <View style={styles.card}>
        <View style={[styles.avatar, avatarColor ? { backgroundColor: avatarColor } : null]}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        <Text style={styles.name}>{displayName || 'Player'}</Text>
        {!guest && country ? (
          <Text style={styles.country}>
            {flagEmoji(country)} {countryName(country)}
          </Text>
        ) : null}
        {email && <Text style={styles.email}>{email}</Text>}

        {guest ? (
          <Text style={styles.guestText}>
            Playing as a guest. Play vs Computer works without an account — sign in to play online, earn a rating and
            keep your games with you.
          </Text>
        ) : (
          <View style={styles.statRow}>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{rating}</Text>
              <Text style={styles.statLabel}>Rating</Text>
            </View>
          </View>
        )}
        {!guest && stats && (
          <View style={styles.recordRow}>
            {(
              [
                ['Played', stats.played],
                ['Won', stats.won],
                ['Draw', stats.drawn],
                ['Lost', stats.lost],
              ] as const
            ).map(([label, value]) => (
              <View key={label} style={styles.recordBox}>
                <Text style={styles.recordValue}>{value}</Text>
                <Text style={styles.statLabel}>{label}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {!guest && onEditProfile && (
        <Tap style={styles.historyRow} hoverStyle={styles.rowHover} onPress={onEditProfile}>
          <Icon name="user" color={boardTheme.selected} size={18} />
          <Text style={styles.historyText}>Edit profile & settings</Text>
          <Icon name="chevronRight" size={16} />
        </Tap>
      )}

      <Pressable style={({ pressed }) => [styles.historyRow, pressed && styles.signOutPressed]} onPress={onHistory}>
        <Icon name="history" color={boardTheme.selected} size={18} />
        <Text style={styles.historyText}>Game history & replays</Text>
        <Icon name="chevronRight" size={16} />
      </Pressable>

      <View style={styles.spacer} />

      {guest ? (
        <Pressable style={({ pressed }) => [styles.signInButton, pressed && styles.signOutPressed]} onPress={onSignIn}>
          <Text style={styles.signInText}>Sign in or create an account</Text>
        </Pressable>
      ) : (
        <Pressable style={({ pressed }) => [styles.signOutButton, pressed && styles.signOutPressed]} onPress={onSignOut}>
          <Icon name="close" color={boardTheme.check} size={18} />
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 24 },
  backButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(240, 234, 214, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: boardTheme.light, fontSize: 21, fontWeight: '800' },
  card: {
    backgroundColor: boardTheme.surface,
    borderWidth: 1,
    borderColor: boardTheme.surfaceBorder,
    borderRadius: 18,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: boardTheme.selected,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  avatarText: { color: boardTheme.dark, fontWeight: '800', fontSize: 30 },
  name: { color: boardTheme.light, fontSize: 20, fontWeight: '800' },
  email: { color: boardTheme.light, opacity: 0.5, fontSize: 13, marginTop: 4 },
  statRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 20 },
  recordRow: { flexDirection: 'row', alignSelf: 'stretch', gap: 8, marginTop: 10 },
  recordBox: {
    flex: 1,
    backgroundColor: 'rgba(240, 234, 214, 0.06)',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  recordValue: { color: boardTheme.light, fontSize: 18, fontWeight: '800' },
  country: { color: boardTheme.light, opacity: 0.8, fontSize: 14, fontWeight: '600', marginTop: 4 },
  rowHover: { backgroundColor: '#2A2550' },
  statBox: {
    backgroundColor: 'rgba(240, 234, 214, 0.06)',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minWidth: 64,
    alignItems: 'center',
  },
  statValue: { color: boardTheme.selected, fontSize: 22, fontWeight: '800' },
  statLabel: {
    color: boardTheme.light,
    opacity: 0.5,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 2,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: boardTheme.surface,
    borderWidth: 1,
    borderColor: boardTheme.surfaceBorder,
    borderRadius: 14,
    padding: 16,
    marginTop: 14,
  },
  historyText: { flex: 1, color: boardTheme.light, fontWeight: '700', fontSize: 15 },
  guestText: { color: boardTheme.light, opacity: 0.6, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 16 },
  signInButton: {
    backgroundColor: boardTheme.selected,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: 24,
  },
  signInText: { color: boardTheme.dark, fontWeight: '800', fontSize: 15 },
  spacer: { flex: 1 },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: boardTheme.check,
    borderRadius: 12,
    paddingVertical: 14,
    marginBottom: 24,
  },
  signOutPressed: { opacity: 0.8 },
  signOutText: { color: boardTheme.check, fontWeight: '800', fontSize: 15 },
});
