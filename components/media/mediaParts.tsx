// Small pieces shared by the docked panel (desktop side column) and the floating window / bubble (phones).
import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { boardTheme } from '../../constants/theme';
import { Icon } from '../Icon';
import { Tap } from '../Tap';
import type { MediaState } from './panelTypes';
import { makeStyles, useTheme } from '../../lib/theme';

export const LIVE_GREEN = '#34C26B';

/**
 * The floating window tells its buttons "a drag just ended, ignore this click" (browsers send a click after a drag).
 * Anywhere else the default says no, so the docked panel behaves exactly as before.
 */
export const DragGuardContext = createContext<() => boolean>(() => false);

export function statusLine(s: MediaState, opp: string, blocked: boolean): string {
  if (s.notice) return s.notice;
  switch (s.phase) {
    case 'connecting':
      return 'Connecting…';
    case 'reconnecting':
      return 'Reconnecting… your game is not affected.';
    case 'idle':
      return 'Voice & video is paused.';
    case 'connected':
      if (s.degraded && s.wantCamera) return s.tier === 'off' ? 'Weak connection — audio only.' : 'Weak connection — low-quality video.';
      if (blocked) return `${opp}’s video & voice is blocked.`;
      if (!s.remote.present) return `${opp} hasn’t joined voice & video yet.`;
      if (s.remote.cameraOn && !s.watching) return `${opp} has their camera on — tap Watch.`;
      if (s.remote.micOn && !s.watching) return `${opp} is on mic — tap Watch to listen.`;
      return `Only you and ${opp} can see or hear this. Nothing is recorded.`;
    default:
      return '';
  }
}

export function Avatar({ letter, color, live, dim, size = 34 }: { letter: string; color?: string | null; live: boolean; dim?: boolean; size?: number }) {
  const styles = useStyles();
  return (
    <View style={[styles.avatarFill, dim && styles.avatarDim]}>
      <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }, color ? { backgroundColor: color } : null]}>
        <Text style={[styles.avatarText, { fontSize: Math.round(size * 0.41) }]}>{letter}</Text>
      </View>
      {live && <View style={styles.liveDot} />}
    </View>
  );
}

export function Tag({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <View style={[styles.tag, style]} pointerEvents="none">
      <Text style={styles.tagText} numberOfLines={1}>
        {children}
      </Text>
    </View>
  );
}

type ControlIcon = 'mic' | 'micOff' | 'video' | 'videoOff' | 'eye' | 'eyeOff' | 'more' | 'minimize';

export function Control({
  icon,
  active,
  busy,
  disabled,
  label,
  onPress,
}: {
  icon: ControlIcon;
  active: boolean;
  busy?: boolean;
  disabled?: boolean;
  label: string;
  onPress: () => void;
}) {
  const colors = useTheme();
  const styles = useStyles();
  const dragged = useContext(DragGuardContext);
  return (
    <Tap
      style={[styles.control, active && styles.controlActive, busy && styles.controlBusy]}
      disabled={disabled}
      onPress={() => {
        if (!dragged()) onPress();
      }}
      hitSlop={3}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled: !!disabled }}
    >
      <Icon name={icon} size={19} color={active ? colors.onAccent : colors.text} />
    </Tap>
  );
}

export function Bars({ bars, off }: { bars: number; off: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.bars} accessibilityLabel={off ? 'No connection' : `Connection ${bars} of 3`}>
      {[1, 2, 3].map((n) => (
        <View
          key={n}
          style={[
            styles.bar,
            { height: 5 + n * 4 },
            n <= bars && !off ? { backgroundColor: bars === 1 ? boardTheme.check : LIVE_GREEN } : null,
          ]}
        />
      ))}
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  control: {
    width: 34,
    height: 33,
    borderRadius: 11,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlActive: { backgroundColor: colors.accent },
  controlBusy: { opacity: 0.6 },
  avatarFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  avatarDim: { opacity: 0.55 },
  avatar: { backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.onAccent, fontWeight: '800' },
  liveDot: { position: 'absolute', top: 6, right: 6, width: 10, height: 10, borderRadius: 5, backgroundColor: LIVE_GREEN },
  tag: { position: 'absolute', left: 4, bottom: 3, right: 4 },
  tagText: { color: '#F0EAD6', fontSize: 10, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 3 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, width: 22, height: 17 },
  bar: { width: 5, borderRadius: 1.5, backgroundColor: 'rgba(240, 234, 214, 0.22)' },
}));
