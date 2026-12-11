import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { boardTheme } from '../constants/theme';
import { WEB_HEADER_HEIGHT } from '../lib/useLayout';
import { ChessMark } from './ChessMark';
import { Icon } from './Icon';
import { Tap } from './Tap';
import { ThemeIconButton } from './ThemeToggle';
import { makeStyles } from '../lib/theme';

export type NavKey = 'home' | 'play' | 'learn' | 'history' | 'none';

type Props = {
  active: NavKey;
  displayName: string;
  signedIn: boolean;
  online: boolean;
  /** True during a live game: navigation is disabled so a stray click can't abandon it. */
  locked?: boolean;
  pendingChallenges?: number;
  onHome: () => void;
  onPlay: () => void;
  onLearn: () => void;
  onHistory: () => void;
  onInbox?: () => void;
  onProfile: () => void;
  onSignIn: () => void;
};

/** Top navigation bar for the browser at tablet width and up (phones keep their in-screen headers). */
export function WebHeader({
  active,
  displayName,
  signedIn,
  online,
  locked = false,
  pendingChallenges = 0,
  onHome,
  onPlay,
  onLearn,
  onHistory,
  onInbox,
  onProfile,
  onSignIn,
}: Props) {
  const styles = useStyles();
  // Narrow browser windows (tablet / small laptop): everything has to fit in one row, so the name and the "Online" word go
  // first (the dot and the avatar stay), then the link padding shrinks.
  const { width } = useWindowDimensions();
  const compact = width < 980;
  const tight = width < 800;
  const initial = (displayName || 'G').charAt(0).toUpperCase();

  return (
    <View style={styles.bar} role="banner">
      <View style={styles.inner}>
        <Tap style={[styles.brand, tight && styles.brandTight]} onPress={onHome} disabled={locked}>
          <ChessMark size={34} />
          <Text style={styles.brandText}>Chessverse</Text>
        </Tap>

        <View style={[styles.nav, locked && styles.locked]} role="navigation" aria-label="Main">
          <NavLink label="Home" active={active === 'home'} onPress={onHome} disabled={locked} tight={tight} />
          <NavLink label="Play" active={active === 'play'} onPress={onPlay} disabled={locked} tight={tight} />
          <NavLink label="Learn" active={active === 'learn'} onPress={onLearn} disabled={locked} tight={tight} />
          <NavLink label="History" active={active === 'history'} onPress={onHistory} disabled={locked} tight={tight} />
        </View>

        <View style={[styles.right, tight && styles.rightTight]}>
          <View style={[styles.statusPill, !online && styles.statusPillOffline]} accessibilityLabel={online ? 'Online' : 'Offline'}>
            <View style={[styles.dot, online ? styles.dotOnline : styles.dotOffline]} />
            {!compact && <Text style={styles.statusText}>{online ? 'Online' : 'Offline'}</Text>}
          </View>

          <ThemeIconButton size={34} />

          {onInbox && (
            <Tap style={styles.bell} onPress={onInbox} disabled={locked} hitSlop={8} accessibilityLabel="Challenges">
              <Icon name="bell" size={18} />
              {pendingChallenges > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{pendingChallenges > 9 ? '9+' : pendingChallenges}</Text>
                </View>
              )}
            </Tap>
          )}

          {signedIn ? (
            <Tap style={styles.profile} onPress={onProfile} disabled={locked} accessibilityLabel={`Your profile, ${displayName}`}>
              {!compact && (
                <Text style={styles.name} numberOfLines={1}>
                  {displayName}
                </Text>
              )}
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initial}</Text>
              </View>
            </Tap>
          ) : (
            <Tap style={styles.signIn} hoverStyle={styles.signInHover} onPress={onSignIn} disabled={locked}>
              <Text style={styles.signInText}>Sign in</Text>
            </Tap>
          )}
        </View>
      </View>
    </View>
  );
}

function NavLink({
  label,
  active,
  onPress,
  disabled,
  tight,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  disabled?: boolean;
  tight?: boolean;
}) {
  const styles = useStyles();
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      pressScale={1}
      style={[styles.link, tight && styles.linkTight, active && styles.linkActive]}
      hoverStyle={active ? undefined : styles.linkHover}
    >
      <Text style={[styles.linkText, active && styles.linkTextActive]}>{label}</Text>
    </Tap>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  bar: {
    height: WEB_HEADER_HEIGHT,
    width: '100%',
    backgroundColor: colors.dl('#0F0D24', '#FFFFFF'),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    justifyContent: 'center',
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 1280,
    alignSelf: 'center',
    paddingHorizontal: 24,
    gap: 16,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 170 },
  brandTight: { minWidth: 0 },
  brandBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: { color: colors.text, fontSize: 19, fontWeight: '800' },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  locked: { opacity: 0.4 },
  link: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10 },
  linkTight: { paddingHorizontal: 10 },
  linkActive: { backgroundColor: colors.gold(0.16) },
  linkHover: { backgroundColor: colors.ink(0.07) },
  linkText: { color: colors.inkText(0.65), fontSize: 14, fontWeight: '700' },
  linkTextActive: { color: colors.accentText, opacity: 1 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 14, minWidth: 170, justifyContent: 'flex-end' },
  rightTight: { minWidth: 0, gap: 10 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.ink(0.06),
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusPillOffline: { backgroundColor: 'rgba(220, 38, 38, 0.16)' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOnline: { backgroundColor: '#4ADE80' },
  dotOffline: { backgroundColor: boardTheme.check },
  statusText: { color: colors.inkText(0.75), fontSize: 12, fontWeight: '700' },
  bell: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: boardTheme.check,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { color: colors.text, fontSize: 14, fontWeight: '700', maxWidth: 140 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
  signIn: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  signInHover: { backgroundColor: '#E5B352' },
  signInText: { color: colors.onAccent, fontWeight: '800', fontSize: 14 },
}));
