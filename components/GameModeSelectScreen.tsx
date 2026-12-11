import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { edge } from '../constants/theme';
import { Icon } from './Icon';
import { PieceGlyph } from './PieceGlyph';
import { ResponsiveGrid } from './ResponsiveGrid';
import { Tap } from './Tap';
import { ENGINE_NAME } from '../lib/brand';
import { makeStyles, useIconSide } from '../lib/theme';
import { useLayout } from '../lib/useLayout';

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
  const styles = useStyles();
  const iconSide = useIconSide();
  const { shell } = useLayout();
  return (
    <View style={[styles.container, shell && styles.containerWeb]}>
      <View style={styles.header}>
        {onBack && (
          <Tap onPress={onBack} hitSlop={12} style={styles.backButton} accessibilityLabel="Back">
            <Icon name="chevronLeft" size={18} />
          </Tap>
        )}
        <Text style={styles.title}>Choose How to Play</Text>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" style={styles.flex} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        <ResponsiveGrid minItemWidth={320} gap={12}>
        <Tap
          style={styles.card}
          hoverStyle={styles.cardHover}
          onPress={onlineAvailable ? onQuickMatch : onSignInRequired}
          disabled={!onlineAvailable && !onSignInRequired}
        >
          <View style={styles.cardIcon}>
            <PieceGlyph flat type="q" color={iconSide} size={30} />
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
            <PieceGlyph flat type="b" color={iconSide} size={30} />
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
            <PieceGlyph flat type="n" color={iconSide} size={30} />
          </View>
          <View style={styles.cardText}>
            <View style={styles.cardTitleRow}>
              <Text style={styles.cardTitle}>Play with {ENGINE_NAME}</Text>
              <View style={styles.offlineBadge}>
                <Text style={styles.offlineBadgeText}>Works offline</Text>
              </View>
            </View>
            <Text style={styles.cardDesc}>Your coach: explains moves and spots mistakes. No account needed</Text>
          </View>
          <Icon name="chevronRight" size={18} />
        </Tap>

        </ResponsiveGrid>

        <Text style={styles.sectionLabel}>COMING SOON</Text>

        <ResponsiveGrid minItemWidth={320} gap={12}>
        <View style={[styles.card, styles.soonCard]} accessibilityState={{ disabled: true }}>
          <View style={[styles.cardIcon, styles.soonIcon]}>
            <PieceGlyph flat type="r" color={iconSide} size={30} />
          </View>
          <View style={styles.cardText}>
            <View style={styles.cardTitleRow}>
              <Text style={[styles.cardTitle, styles.soonTitle]}>Blitz Tournament</Text>
              <View style={styles.soonBadge}>
                <Text style={styles.soonBadgeText}>Coming soon</Text>
              </View>
            </View>
            <Text style={styles.cardDesc}>Fast 3-minute arenas with a live leaderboard</Text>
          </View>
        </View>

        <View style={[styles.card, styles.soonCard]} accessibilityState={{ disabled: true }}>
          <View style={[styles.cardIcon, styles.soonIcon]}>
            <PieceGlyph flat type="k" color={iconSide} size={30} />
          </View>
          <View style={styles.cardText}>
            <View style={styles.cardTitleRow}>
              <Text style={[styles.cardTitle, styles.soonTitle]}>Chess Championship</Text>
              <View style={styles.soonBadge}>
                <Text style={styles.soonBadgeText}>Coming soon</Text>
              </View>
            </View>
            <Text style={styles.cardDesc}>Climb the bracket and compete for the title</Text>
          </View>
        </View>
        </ResponsiveGrid>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  container: { flex: 1, paddingHorizontal: edge.screen, paddingTop: 8 },
  containerWeb: { width: '100%', maxWidth: 1120, alignSelf: 'center' },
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
  flex: { flex: 1 },
  list: { gap: 12, paddingBottom: 16 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 16,
  },
  cardHover: { backgroundColor: colors.surfaceAlt, borderColor: colors.gold(0.45) },
  cardDisabled: { opacity: 0.55 },
  cardIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.gold(0.12),
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: { flex: 1 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: '700', marginBottom: 3 },
  sectionLabel: { color: colors.inkText(0.4), fontSize: 11, fontWeight: '800', letterSpacing: 2, marginTop: 8, marginBottom: -4 },
  // Not available yet: dashed border, faded icon and softer title. The text itself is not faded with opacity, so it
  // stays readable (contrast 4.5:1 or more in both themes).
  soonCard: { borderStyle: 'dashed' },
  soonIcon: { backgroundColor: colors.ink(0.06), opacity: 0.6 },
  soonTitle: { color: colors.inkText(0.72) },
  soonBadge: {
    backgroundColor: colors.gold(0.16),
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  soonBadgeText: { color: colors.accentText, fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
  cardDesc: { color: colors.inkText(0.55), fontSize: 13, lineHeight: 18 },
  offlineBadge: {
    backgroundColor: 'rgba(74, 222, 128, 0.16)',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  offlineBadgeText: { color: colors.successText, fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
  spacer: { flex: 1 },
  footnote: { color: colors.inkText(0.35), fontSize: 12, textAlign: 'center', marginBottom: 24 },
}));
