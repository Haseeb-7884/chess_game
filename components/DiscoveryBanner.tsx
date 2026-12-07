import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import type { Lesson } from '../lib/openings';
import { PieceGlyph } from './PieceGlyph';
import { Tap } from './Tap';
import { ENGINE_NAME } from '../lib/brand';
import { makeStyles, useIconSide } from '../lib/theme';

export type Discovery = {
  lesson: Lesson;
  /** First time this has ever been discovered on this device. */
  isNew: boolean;
  /** The player made it (otherwise the computer played it against them). */
  byYou: boolean;
};

type Props = {
  item: Discovery;
  onShow: () => void;
  onDismiss: () => void;
};

const AUTO_HIDE_MS = 11000;

/** Slides in over the game when an opening or formation is recognised. */
export function DiscoveryBanner({ item, onShow, onDismiss }: Props) {
  const styles = useStyles();
  const iconSide = useIconSide();
  const slide = useRef(new Animated.Value(0)).current;
  const { lesson, isNew, byYou } = item;

  useEffect(() => {
    slide.setValue(0);
    Animated.timing(slide, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const timer = setTimeout(onDismiss, AUTO_HIDE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id]);

  const kindLabel = lesson.kind === 'opening' ? 'OPENING' : 'FORMATION';
  const tag = isNew ? `NEW ${kindLabel} UNLOCKED` : `${kindLabel} SPOTTED`;
  const who =
    lesson.kind === 'formation' ? 'You built this' : byYou ? 'You played this' : `${ENGINE_NAME} played this against you`;

  return (
    <Animated.View
      style={[
        styles.wrap,
        { opacity: slide, transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) }] },
      ]}
      pointerEvents="box-none"
    >
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.iconBox}>
            <PieceGlyph flat type={lesson.kind === 'opening' ? 'n' : 'r'} color={iconSide} size={34} />
          </View>
          <View style={styles.texts}>
            <Text style={[styles.tag, !isNew && styles.tagMuted]}>{tag}</Text>
            <Text style={styles.name} numberOfLines={1}>
              {lesson.name}
            </Text>
            <Text style={styles.who}>{who}</Text>
          </View>
        </View>
        <Text style={styles.idea} numberOfLines={3}>
          {lesson.idea}
        </Text>
        <View style={styles.buttons}>
          <Tap style={styles.showButton} onPress={onShow}>
            <Text style={styles.showText}>Show me how</Text>
          </Tap>
          <Tap style={styles.dismissButton} onPress={onDismiss}>
            <Text style={styles.dismissText}>Got it</Text>
          </Tap>
        </View>
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  wrap: { position: 'absolute', top: 52, left: 0, right: 0, alignItems: 'center', paddingHorizontal: 16, zIndex: 20 },
  card: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1.5,
    borderColor: colors.gold(0.7),
    borderRadius: 16,
    padding: 14,
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.gold(0.16),
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1 },
  tag: { color: colors.accentText, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  tagMuted: { color: colors.inkText(0.55) },
  name: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 1 },
  who: { color: colors.inkText(0.6), fontSize: 12, marginTop: 1 },
  idea: { color: colors.inkText(0.85), fontSize: 13, lineHeight: 18 },
  buttons: { flexDirection: 'row', gap: 10 },
  showButton: { flex: 1, backgroundColor: colors.accent, borderRadius: 10, paddingVertical: 9, alignItems: 'center' },
  showText: { color: colors.onAccent, fontWeight: '800', fontSize: 14 },
  dismissButton: {
    paddingHorizontal: 18,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    backgroundColor: colors.ink(0.1),
  },
  dismissText: { color: colors.text, fontWeight: '700', fontSize: 14 },
}));
