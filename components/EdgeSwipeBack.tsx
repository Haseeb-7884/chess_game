import { useRef } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Icon } from './Icon';
import { makeStyles, useTheme } from '../lib/theme';

type Props = {
  /** Called when the user finishes a swipe from the left edge. Same action as the Back button. */
  onBack: () => void;
};

const STRIP_WIDTH = 14;
const TRIGGER_DISTANCE = 70;
const TRIGGER_VELOCITY = 650;

// iPhones have no system back gesture inside an app (Android does), so the app draws its own:
// drag from the left edge and a small chevron follows your finger; let go past the threshold to go back.
export function EdgeSwipeBack({ onBack }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const drag = useRef(new Animated.Value(0)).current;
  const web = Platform.OS === 'web';

  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX(10)
    .failOffsetY([-24, 24])
    .onUpdate((e) => drag.setValue(Math.max(0, Math.min(e.translationX, 120))))
    .onEnd((e) => {
      const go = e.translationX > TRIGGER_DISTANCE || e.velocityX > TRIGGER_VELOCITY;
      Animated.timing(drag, { toValue: 0, duration: 160, useNativeDriver: !web }).start();
      if (go) onBack();
    })
    .onFinalize(() => {
      Animated.timing(drag, { toValue: 0, duration: 160, useNativeDriver: !web }).start();
    });

  const bubbleStyle = {
    opacity: drag.interpolate({ inputRange: [0, 16, 70], outputRange: [0, 0.5, 1], extrapolate: 'clamp' }),
    transform: [
      { translateX: drag.interpolate({ inputRange: [0, 120], outputRange: [-40, 20], extrapolate: 'clamp' }) },
      { scale: drag.interpolate({ inputRange: [0, 70, 120], outputRange: [0.7, 1, 1.1], extrapolate: 'clamp' }) },
    ],
  };

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <Animated.View style={[styles.bubble, bubbleStyle]} pointerEvents="none">
        <Icon name="chevronLeft" size={18} color={colors.onAccent} />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <View style={styles.strip} />
      </GestureDetector>
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  wrap: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 140, zIndex: 50 },
  strip: { position: 'absolute', top: 70, bottom: 70, left: 0, width: STRIP_WIDTH },
  bubble: {
    position: 'absolute',
    top: '50%',
    left: 0,
    marginTop: -20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
