import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { loadLiveKit } from '../../lib/media/transport.native';
import type { VideoHandle } from '../../lib/media/types';

/** Draws one LiveKit video (ours mirrored, theirs not). Renders nothing if the video library is not available. */
export function VideoSurface({ handle, style }: { handle: VideoHandle; style?: StyleProp<ViewStyle> }) {
  const lk = loadLiveKit();
  const VideoTrack = lk?.rn?.VideoTrack;
  if (!VideoTrack) return null;
  return (
    <View style={[styles.fill, style]}>
      <VideoTrack trackRef={handle.ref} mirror={handle.mirror} objectFit="cover" style={styles.fill} />
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1, width: '100%', height: '100%' } });
