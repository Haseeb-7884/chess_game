import { Pressable, StyleSheet, Text, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import { Icon } from './Icon';
import { Tap } from './Tap';

type Props = {
  /** Omit on a tab root (the tab bar / header is the navigation). */
  onBack?: () => void;
  onQuickMatch: () => void;
  onChallengeFriend: () => void;
  onPlayComputer: () => void;
  /** Online modes need a connection and an account; vs Computer never does. */
  onlineAvailable: boolean;
  onlineHint?: string;
  /** Not signed in: tapping an online mode opens the sign-in screen instead of being disabled. */
  onSignInRequired?: () => void;
};

export function GameModeSelectScreen({
  onBack,
  onQuickMatch,
  onChallengeFriend,
  onPlayComputer,
  onlineAvailable,
  onlineHint,
  onSignInRequired,
}: Props) {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        {onBack && (
          <Pressable onPress={onBack} hitSlop={12} style={styles.backButton}>
            <Icon name="chevronLeft" size={18} />
          </Pressable>
        )}
        <Text style={styles.title}>Choose How to Play</Text>
      </View>

      <View style={styles.list}>
        <Tap
          style={styles.card}
          hoverStyle={styles.cardHover}
          onPress={onlineAvailable ? onQuickMatch : onSignInRequired}
          disabled={!onlineAvailable && !onSignInRequired}
        >
          <View style={styles.cardIcon}>
            <Icon name="lightning" color={boardTheme.selected} size={22} />
          </View>
          <View style={styles.cardText}>
            <Text style={styles.cardTitle}>Quick Match</Text>
            <Text style={styles.cardDesc}>
              {onlineAvailable ? 'Get matched with an opponent instantly' : onlineHint ?? 'Needs an internet connection'}
            </Text>
          </View>
          <Icon name="chevronRight" size={18} />
        </Tap>

        <Tap
          style={styles.card}
          hoverStyle={styles.cardHover}
          onPress={onlineAvailable ? onChallengeFriend : onSignInRequired}
          disabled={!onlineAvailable && !onSignInRequired}
        >
          <View style={styles.cardIcon}>
            <Icon name="personAdd" color={boardTheme.selected} size={22} />
          </View>
          <View style={styles.cardText}>
            <Text style={styles.cardTitle}>Challenge a Friend</Text>
            <Text style={styles.cardDesc}>
              {onlineAvailable ? 'Invite someone by link, QR, or username' : onlineHint ?? 'Needs an internet connection'}
            </Text>
          </View>
          <Icon name="chevronRight" size={18} />
        </Tap>

        <Tap style={styles.card} hoverStyle={styles.cardHover} onPress={onPlayComputer}>
          <View style={styles.cardIcon}>
            <Icon name="cpu" color={boardTheme.selected} size={22} />
          </View>
          <View style={styles.cardText}>
            <View style={styles.cardTitleRow}>
              <Text style={styles.cardTitle}>Play vs Computer</Text>
              <View style={styles.offlineBadge}>
                <Text style={styles.offlineBadgeText}>Works offline</Text>
              </View>
            </View>
            <Text style={styles.cardDesc}>Four difficulty levels, no account or internet needed</Text>
          </View>
          <Icon name="chevronRight" size={18} />
        </Tap>
      </View>

      <View style={styles.spacer} />
      <Text style={styles.footnote}>More modes coming soon · Ranked · Tournaments</Text>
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
  list: { gap: 14 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: boardTheme.surface,
    borderWidth: 1,
    borderColor: boardTheme.surfaceBorder,
    borderRadius: 16,
    padding: 16,
  },
  cardHover: { backgroundColor: '#2A2550', borderColor: 'rgba(217, 164, 65, 0.45)' },
  cardDisabled: { opacity: 0.55 },
  cardIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(217, 164, 65, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: { flex: 1 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  cardTitle: { color: boardTheme.light, fontSize: 16, fontWeight: '700', marginBottom: 3 },
  cardDesc: { color: boardTheme.light, opacity: 0.55, fontSize: 13, lineHeight: 18 },
  offlineBadge: {
    backgroundColor: 'rgba(74, 222, 128, 0.16)',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  offlineBadgeText: { color: '#4ADE80', fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
  spacer: { flex: 1 },
  footnote: { color: boardTheme.light, opacity: 0.35, fontSize: 12, textAlign: 'center', marginBottom: 24 },
});
