import { Pressable, StyleSheet, Text, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import { WEB_HEADER_HEIGHT } from '../lib/useLayout';
import { Icon } from './Icon';
import { Tap } from './Tap';

export type NavKey = 'home' | 'play' | 'history' | 'none';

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
  onHistory,
  onInbox,
  onProfile,
  onSignIn,
}: Props) {
  const initial = (displayName || 'G').charAt(0).toUpperCase();

  return (
    <View style={styles.bar}>
      <View style={styles.inner}>
        <Pressable style={styles.brand} onPress={onHome} disabled={locked}>
          <View style={styles.brandBadge}>
            <Icon name="crown" color={boardTheme.dark} size={18} filled />
          </View>
          <Text style={styles.brandText}>Chessverse</Text>
        </Pressable>

        <View style={[styles.nav, locked && styles.locked]}>
          <NavLink label="Home" active={active === 'home'} onPress={onHome} disabled={locked} />
          <NavLink label="Play" active={active === 'play'} onPress={onPlay} disabled={locked} />
          <NavLink label="History" active={active === 'history'} onPress={onHistory} disabled={locked} />
        </View>

        <View style={styles.right}>
          <View style={[styles.statusPill, !online && styles.statusPillOffline]}>
            <View style={[styles.dot, online ? styles.dotOnline : styles.dotOffline]} />
            <Text style={styles.statusText}>{online ? 'Online' : 'Offline'}</Text>
          </View>

          {onInbox && (
            <Pressable style={styles.bell} onPress={onInbox} disabled={locked} hitSlop={8}>
              <Icon name="bell" size={18} />
              {pendingChallenges > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{pendingChallenges > 9 ? '9+' : pendingChallenges}</Text>
                </View>
              )}
            </Pressable>
          )}

          {signedIn ? (
            <Pressable style={styles.profile} onPress={onProfile} disabled={locked}>
              <Text style={styles.name} numberOfLines={1}>
                {displayName}
              </Text>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initial}</Text>
              </View>
            </Pressable>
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
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      pressScale={1}
      style={[styles.link, active && styles.linkActive]}
      hoverStyle={active ? undefined : styles.linkHover}
    >
      <Text style={[styles.linkText, active && styles.linkTextActive]}>{label}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: WEB_HEADER_HEIGHT,
    width: '100%',
    backgroundColor: '#0F0D24',
    borderBottomWidth: 1,
    borderBottomColor: boardTheme.surfaceBorder,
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
  brandBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: boardTheme.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: { color: boardTheme.light, fontSize: 19, fontWeight: '800' },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  locked: { opacity: 0.4 },
  link: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10 },
  linkActive: { backgroundColor: 'rgba(217, 164, 65, 0.16)' },
  linkHover: { backgroundColor: 'rgba(240, 234, 214, 0.07)' },
  linkText: { color: boardTheme.light, opacity: 0.65, fontSize: 14, fontWeight: '700' },
  linkTextActive: { color: boardTheme.selected, opacity: 1 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 14, minWidth: 170, justifyContent: 'flex-end' },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(240, 234, 214, 0.06)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusPillOffline: { backgroundColor: 'rgba(220, 38, 38, 0.16)' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOnline: { backgroundColor: '#4ADE80' },
  dotOffline: { backgroundColor: boardTheme.check },
  statusText: { color: boardTheme.light, opacity: 0.75, fontSize: 12, fontWeight: '700' },
  bell: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(240, 234, 214, 0.08)',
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
  name: { color: boardTheme.light, fontSize: 14, fontWeight: '700', maxWidth: 140 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: boardTheme.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: boardTheme.dark, fontWeight: '800', fontSize: 15 },
  signIn: {
    backgroundColor: boardTheme.selected,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  signInHover: { backgroundColor: '#E5B352' },
  signInText: { color: boardTheme.dark, fontWeight: '800', fontSize: 14 },
});
