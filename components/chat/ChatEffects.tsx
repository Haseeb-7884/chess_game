// What the players SEE: a floating emoji rising from your own bar (or falling from your opponent's bar onto the board)
// and a short speech bubble for phrases and typed messages. Drawn inside the player bar's wrapper, so no screen
// measuring is needed and nothing here can intercept a tap on the board.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import type { ChatEffect, ChatSession } from '../../lib/chat/session';
import { makeStyles } from '../../lib/theme';

const EMOJI_MS = 1900;
const MAX_EMOJIS = 4;

type Side = 'self' | 'peer';

/** How long a bubble stays: long enough to read, a little longer for longer sentences. */
export const bubbleMs = (text: string) => Math.min(6500, 2600 + Array.from(text).length * 45);

export function EffectLayer({ session, side }: { session: ChatSession; side: Side }) {
  const styles = useStyles();
  const [emojis, setEmojis] = useState<ChatEffect[]>([]);
  const [bubble, setBubble] = useState<ChatEffect | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const off = session.onEffect((e) => {
      if (e.from !== side) return;
      if (e.kind === 'emoji') {
        setEmojis((prev) => [...prev.slice(-(MAX_EMOJIS - 1)), e]);
        return;
      }
      setBubble(e);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setBubble((cur) => (cur && cur.key === e.key ? null : cur)), bubbleMs(e.text));
    });
    return () => {
      off();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [session, side]);

  const done = useCallback((key: number) => setEmojis((prev) => prev.filter((x) => x.key !== key)), []);

  return (
    <View pointerEvents="none" style={styles.layer}>
      {emojis.map((e) => (
        <FloatingEmoji key={e.key} effect={e} dir={side === 'self' ? -1 : 1} onDone={done} />
      ))}
      {bubble ? <SpeechBubble key={bubble.key} effect={bubble} side={side} /> : null}
    </View>
  );
}

function FloatingEmoji({ effect, dir, onDone }: { effect: ChatEffect; dir: 1 | -1; onDone: (key: number) => void }) {
  const styles = useStyles();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.timing(t, { toValue: 1, duration: EMOJI_MS, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' });
    anim.start(({ finished }) => {
      if (finished) onDone(effect.key);
    });
    // Safety net: if the animation callback is lost (a hidden browser tab pauses animations), still clean up.
    const guard = setTimeout(() => onDone(effect.key), EMOJI_MS + 4000);
    return () => {
      anim.stop();
      clearTimeout(guard);
    };
  }, [t, onDone, effect.key]);

  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [0, dir * 150] });
  const opacity = t.interpolate({ inputRange: [0, 0.08, 0.7, 1], outputRange: [0, 1, 1, 0] });
  const scale = t.interpolate({ inputRange: [0, 0.15, 0.35, 1], outputRange: [0.4, 1.5, 1.2, 1] });
  const left = 70 + ((effect.key * 53) % 170); // somewhere along the bar, clear of the avatar
  return (
    <Animated.View
      testID="chat-floating-emoji"
      style={[styles.emojiWrap, dir === -1 ? styles.emojiFromBottom : styles.emojiFromTop, { left, opacity, transform: [{ translateY }, { scale }] }]}
    >
      <Text style={styles.emoji}>{effect.text}</Text>
    </Animated.View>
  );
}

function SpeechBubble({ effect, side }: { effect: ChatEffect; side: Side }) {
  const styles = useStyles();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.timing(a, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' });
    anim.start();
    return () => anim.stop();
  }, [a]);
  const translateY = a.interpolate({ inputRange: [0, 1], outputRange: [side === 'self' ? 8 : -8, 0] });
  return (
    <Animated.View
      testID={`chat-bubble-${side}`}
      accessibilityLiveRegion="polite"
      style={[styles.bubble, side === 'self' ? styles.bubbleSelf : styles.bubblePeer, { opacity: a, transform: [{ translateY }] }]}
    >
      <Text style={styles.bubbleText} numberOfLines={3}>
        {effect.text}
      </Text>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  emojiWrap: { position: 'absolute', width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  emojiFromBottom: { bottom: 8 },
  emojiFromTop: { top: 8 },
  emoji: { fontSize: 34 },
  bubble: {
    position: 'absolute',
    maxWidth: '78%',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: colors.dl('#F0EAD6', '#E4DFD0'),
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 10,
  },
  bubblePeer: { top: '100%', left: 54, marginTop: -2, borderTopLeftRadius: 4 },
  bubbleSelf: { bottom: '100%', right: 14, marginBottom: -2, borderBottomRightRadius: 4, backgroundColor: colors.accent },
  bubbleText: { color: colors.onAccent, fontSize: 14, fontWeight: '700' },
}));
