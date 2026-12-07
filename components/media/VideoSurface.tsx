// Browser: draws one LiveKit video in a <video> element (ours mirrored, theirs not). Both are muted here - the
// opponent's voice is played by their own hidden <audio> element (lib/media/transport.ts), so there is never an echo.
import { createElement, useEffect, useRef } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { VideoHandle } from '../../lib/media/types';

type Attachable = { attach(el: HTMLVideoElement): unknown; detach(el: HTMLVideoElement): unknown };

export function VideoSurface({ handle, style }: { handle: VideoHandle; style?: StyleProp<ViewStyle> }) {
  const elRef = useRef<HTMLVideoElement | null>(null);
  const track = (handle.ref as { publication?: { track?: Attachable } } | null)?.publication?.track;
  const mirror = handle.mirror;

  useEffect(() => {
    const el = elRef.current;
    if (!el || !track) return;
    try {
      track.attach(el);
    } catch {
      // a track that vanished a moment ago: the tile simply stays on its placeholder
    }
    return () => {
      try {
        track.detach(el);
      } catch {
        // ignore
      }
    };
  }, [track, handle.key]);

  return (
    <View style={[styles.fill, style]}>
      {createElement('video', {
        ref: elRef,
        autoPlay: true,
        playsInline: true,
        muted: true,
        disablePictureInPicture: true,
        style: {
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          background: '#000',
          transform: mirror ? 'scaleX(-1)' : undefined,
        },
      })}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1, width: '100%', height: '100%' } });
