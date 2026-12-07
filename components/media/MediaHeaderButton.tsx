import { StyleSheet, View } from 'react-native';
import type { MediaSession } from '../../lib/media/session';
import { Icon } from '../Icon';
import { Tap } from '../Tap';
import { useMediaState } from './useMediaState';
import { makeStyles, useTheme } from '../../lib/theme';

const LIVE_GREEN = '#34C26B';

type Props = { session: MediaSession; open: boolean; onPress: () => void };

/**
 * The little camera button in the game header. Invisible when live media cannot work here (Expo Go, web, server not
 * set up), so those builds look exactly as before. A green dot means the opponent has their camera / mic on; a gold dot
 * means yours is on.
 */
export function MediaHeaderButton({ session, open, onPress }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const s = useMediaState(session);
  const visible = (s.ready || !s.standby) && s.phase !== 'unavailable' && s.phase !== 'ended';
  if (!visible) return null;

  const theirs = s.remote.cameraOn || s.remote.micOn;
  const mine = s.cameraLive || s.micLive;
  const busy = s.phase === 'connecting' || s.phase === 'reconnecting';
  const off = !s.standby;

  return (
    <Tap
      onPress={onPress}
      hitSlop={12}
      style={[styles.button, open && styles.open, busy && styles.busy]}
      accessibilityRole="button"
      accessibilityLabel={open ? 'Hide voice and video chat' : 'Show voice and video chat'}
    >
      <Icon name={off ? 'videoOff' : 'video'} size={18} color={open ? colors.onAccent : colors.text} />
      {theirs ? <View style={[styles.dot, { backgroundColor: LIVE_GREEN }]} /> : mine ? <View style={[styles.dot, { backgroundColor: colors.accent }]} /> : null}
    </Tap>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  button: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink(0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  open: { backgroundColor: colors.accent },
  busy: { opacity: 0.6 },
  dot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: colors.bg,
  },
}));
