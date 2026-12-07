import { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { boardTheme, edge } from '../constants/theme';
import { Icon } from './Icon';
import { Tap } from './Tap';
import { makeStyles, useTheme } from '../lib/theme';

export type TabKey = 'home' | 'play' | 'learn' | 'history' | 'profile';

type Props = {
  active: TabKey | null;
  onSelect: (tab: TabKey) => void;
  /** Pending challenge count, shown on the Play tab. */
  playBadge?: number;
  signedIn: boolean;
};

const ICONS: Record<TabKey, 'home' | 'board' | 'book' | 'history' | 'user'> = {
  home: 'home',
  play: 'board',
  learn: 'book',
  history: 'history',
  profile: 'user',
};

/**
 * Phone navigation: four always-reachable destinations at the thumb. Hidden during a live game
 * and replay (those screens own the whole display).
 */
export function BottomTabs({ active, onSelect, playBadge = 0, signedIn }: Props) {
  const styles = useStyles();
  const labels: Record<TabKey, string> = {
    home: 'Home',
    play: 'Play',
    learn: 'Learn',
    history: 'History',
    profile: signedIn ? 'Profile' : 'Account',
  };
  const order: TabKey[] = ['home', 'play', 'learn', 'history', 'profile'];

  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {order.map((key) => (
        <TabItem
          key={key}
          label={labels[key]}
          icon={ICONS[key]}
          active={active === key}
          badge={key === 'play' ? playBadge : 0}
          onPress={() => {
            if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
            onSelect(key);
          }}
        />
      ))}
    </View>
  );
}

function TabItem({
  label,
  icon,
  active,
  badge,
  onPress,
}: {
  label: string;
  icon: 'home' | 'board' | 'book' | 'history' | 'user';
  active: boolean;
  badge: number;
  onPress: () => void;
}) {
  const colors = useTheme();
  const styles = useStyles();
  const progress = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: active ? 1 : 0,
      duration: 180,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [active, progress]);

  const color = active ? colors.accentText : colors.inkText(0.55);

  return (
    <Tap
      style={styles.item}
      hoverStyle={styles.itemHover}
      onPress={onPress}
      pressScale={0.92}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
    >
      <View style={styles.iconWrap}>
        <Animated.View
          style={[
            styles.pill,
            { opacity: progress, transform: [{ scaleX: progress.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] },
          ]}
        />
        <Icon name={icon} size={22} color={color} filled={active && icon !== 'board' && icon !== 'history'} />
        {badge > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
          </View>
        )}
      </View>
      <Text style={[styles.label, active && styles.labelActive]}>{label}</Text>
    </Tap>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.dl('#0F0D24', '#FFFFFF'),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 6,
    paddingBottom: 4,
    paddingHorizontal: edge.tab,
  },
  item: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4, borderRadius: 14 },
  itemHover: { backgroundColor: colors.ink(0.05) },
  iconWrap: { width: 54, height: 30, alignItems: 'center', justifyContent: 'center' },
  pill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 15,
    backgroundColor: colors.gold(0.16),
  },
  label: { color: colors.inkText(0.55), fontSize: 11, fontWeight: '700' },
  labelActive: { color: colors.accentText },
  badge: {
    position: 'absolute',
    top: -2,
    right: 6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: boardTheme.check,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
}));
