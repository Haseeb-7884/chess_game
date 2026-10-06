import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform } from 'react-native';

type Props = {
  /** Changes whenever the visible screen changes. */
  screenKey: string;
  /** Skip the animation (battery saver / reduced motion). */
  disabled?: boolean;
  children: ReactNode;
};

/** A short fade + rise when the screen changes, so navigation feels connected instead of jumping. */
export function ScreenTransition({ screenKey, disabled, children }: Props) {
  const progress = useRef(new Animated.Value(1)).current;

  useLayoutEffect(() => {
    if (disabled) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [screenKey, disabled, progress]);

  return (
    <Animated.View
      style={{
        flex: 1,
        width: '100%',
        opacity: progress,
        transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}
