import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { boardTheme, edge } from '../constants/theme';
import { countryName, flagEmoji } from '../lib/countries';
import { fetchMyGames, outcomeFor } from '../lib/history';
import { Icon } from './Icon';
import { Tap } from './Tap';
import { AppearanceSwitch } from './ThemeToggle';
import { makeStyles, useTheme } from '../lib/theme';
import { useLayout } from '../lib/useLayout';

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
  /** Opens About & legal (privacy policy, terms, community rules, support, account deletion). */
  onAbout?: () => void;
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
  onAbout,
}: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const { shell } = useLayout();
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

  const cardEl = (
  <View style={[styles.card, shell && styles.cardWeb]}>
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
            Playing as a guest. Playing Zeno works without an account — sign in to play online, earn a rating and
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
  );

  const menuEl = (
    <>
    {!guest && onEditProfile && (
      <Tap style={styles.historyRow} hoverStyle={styles.rowHover} onPress={onEditProfile}>
        <Icon name="user" color={colors.accentText} size={18} />
        <Text style={styles.historyText}>Edit profile & settings</Text>
        <Icon name="chevronRight" size={16} />
      </Tap>
    )}

    <AppearanceSwitch />

    <Tap style={styles.historyRow} onPress={onHistory}>
      <Icon name="history" color={colors.accentText} size={18} />
      <Text style={styles.historyText}>Game history & replays</Text>
      <Icon name="chevronRight" size={16} />
    </Tap>

    {onAbout && (
      <Tap style={styles.historyRow} hoverStyle={styles.rowHover} onPress={onAbout} accessibilityRole="button" testID="profile-about">
        <Icon name="book" color={colors.accentText} size={18} />
        <Text style={styles.historyText}>About & legal</Text>
        <Icon name="chevronRight" size={16} />
      </Tap>
    )}
    </>
  );

  const signEl = (
    <>
    {guest ? (
      <Tap style={styles.signInButton} onPress={onSignIn}>
        <Text style={styles.signInText}>Sign in or create an account</Text>
      </Tap>
    ) : (
      <Tap style={styles.signOutButton} onPress={onSignOut}>
        <Icon name="close" color={colors.dangerText} size={18} />
        <Text style={styles.signOutText}>Sign Out</Text>
      </Tap>
    )}
    </>
  );

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.container, shell && styles.containerWeb]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        {onBack && (
          <Tap onPress={onBack} hitSlop={12} style={styles.backButton} accessibilityLabel="Back">
            <Icon name="chevronLeft" size={18} />
          </Tap>
        )}
        <Text style={styles.title}>Profile</Text>
      </View>

      {shell ? (
        <View style={styles.cols}>
          <View style={styles.colLeft}>{cardEl}</View>
          <View style={styles.colRight}>
            {menuEl}
            <View style={styles.signGap} />
            {signEl}
          </View>
        </View>
      ) : (
        <>
          {cardEl}
          {menuEl}
          <View style={styles.spacer} />
          {signEl}
        </>
      )}
    </ScrollView>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  // The page scrolls: with the Appearance card and About & legal it is taller than most phone screens, and Sign Out
  // sits at the very end. flexGrow keeps Sign Out at the bottom when everything fits.
  scroll: { flex: 1 },
  container: { flexGrow: 1, paddingHorizontal: edge.screen, paddingTop: 8, paddingBottom: 24 },
  containerWeb: { width: '100%', maxWidth: 960, alignSelf: 'center' },
  cols: { flexDirection: 'row', gap: 28, alignItems: 'flex-start' },
  colLeft: { width: 340, flexShrink: 0 },
  cardWeb: { alignSelf: 'stretch' },
  colRight: { flex: 1, minWidth: 0, marginTop: -14 },
  signGap: { height: 18 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 24 },
  backButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.text, fontSize: 21, fontWeight: '800' },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  avatarText: { color: colors.onAccent, fontWeight: '800', fontSize: 30 },
  name: { color: colors.text, fontSize: 20, fontWeight: '800' },
  email: { color: colors.inkText(0.5), fontSize: 13, marginTop: 4 },
  statRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 20 },
  recordRow: { flexDirection: 'row', alignSelf: 'stretch', gap: 8, marginTop: 10 },
  recordBox: {
    flex: 1,
    backgroundColor: colors.ink(0.06),
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  recordValue: { color: colors.text, fontSize: 18, fontWeight: '800' },
  country: { color: colors.inkText(0.8), fontSize: 14, fontWeight: '600', marginTop: 4 },
  rowHover: { backgroundColor: colors.surfaceAlt },
  statBox: {
    backgroundColor: colors.ink(0.06),
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minWidth: 64,
    alignItems: 'center',
  },
  statValue: { color: colors.accentText, fontSize: 22, fontWeight: '800' },
  statLabel: {
    color: colors.inkText(0.5),
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 2,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 16,
    marginTop: 14,
  },
  historyText: { flex: 1, color: colors.text, fontWeight: '700', fontSize: 15 },
  guestText: { color: colors.inkText(0.6), fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 16 },
  signInButton: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: 24,
  },
  signInText: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
  spacer: { flexGrow: 1, minHeight: 20 },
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
  signOutText: { color: colors.dangerText, fontWeight: '800', fontSize: 15 },
}));
