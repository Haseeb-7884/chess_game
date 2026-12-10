import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../lib/theme';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  /** Extra style while the mouse is over it (browser only). */
  hoverStyle?: StyleProp<ViewStyle>;
  /** Scale while pressed. 1 disables the squish. */
  pressScale?: number;
  children?: ReactNode;
};

const isWeb = Platform.OS === 'web';
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// Show the focus ring only when the user is navigating with the keyboard (not after a mouse click or tap).
let keyboardModality = false;
if (isWeb && typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') keyboardModality = true;
  });
  window.addEventListener('pointerdown', () => {
    keyboardModality = false;
  });
}

// Web-only styling the RN types don't know about (cursor, CSS colour transitions).
const webBase = isWeb
  ? ({
      cursor: 'pointer',
      transitionProperty: 'background-color, border-color, opacity',
      transitionDuration: '140ms',
    } as unknown as ViewStyle)
  : null;
const webFocus = {
  outlineStyle: 'solid',
  outlineWidth: 2,
  outlineOffset: 2,
} as const;

/**
 * The app's pressable. Every button, card, link and tab uses it so everything feels alive and
 * clickable: a springy press "squish" + a small fade on touch screens and in the browser, a hover
 * highlight (with a smooth transition) and a visible keyboard-focus ring in the browser.
 *
 * On phones the press feedback is driven entirely by one native animated value, so touching a button causes NO React
 * re-render at all (the old version re-rendered the button and everything inside it on touch-down and again on
 * release, right when the thumb was waiting for the app to react).
 */
export function Tap({
  style,
  hoverStyle,
  pressScale = 0.96,
  disabled,
  children,
  onPressIn,
  onPressOut,
  onHoverIn,
  onHoverOut,
  onFocus,
  onBlur,
  ...rest
}: Props) {
  const colors = useTheme();
  // 0 = resting, 1 = finger down. Scale and (on phones) opacity are both interpolated from it.
  const press = useRef(new Animated.Value(0)).current;
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false); // browser only (CSS opacity transition); never set on phones

  const styleOpacity = (StyleSheet.flatten(style) as ViewStyle | undefined)?.opacity;
  const baseOpacity = typeof styleOpacity === 'number' ? styleOpacity : 1;
  const scale = useMemo(() => press.interpolate({ inputRange: [0, 1], outputRange: [1, pressScale] }), [press, pressScale]);
  const fade = useMemo(
    () => press.interpolate({ inputRange: [0, 1], outputRange: [baseOpacity, baseOpacity * 0.88], extrapolate: 'clamp' }),
    [press, baseOpacity],
  );

  function springTo(value: number) {
    Animated.spring(press, { toValue: value, speed: 42, bounciness: 7, useNativeDriver: !isWeb }).start();
  }

  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        if (!disabled) {
          if (isWeb) setPressed(true);
          springTo(1);
        }
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (isWeb) setPressed(false);
        springTo(0);
        onPressOut?.(e);
      }}
      onHoverIn={(e) => {
        setHovered(true);
        onHoverIn?.(e);
      }}
      onHoverOut={(e) => {
        setHovered(false);
        onHoverOut?.(e);
      }}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={[
        webBase,
        style,
        hovered && !disabled ? hoverStyle : null,
        focused && isWeb && keyboardModality ? ({ ...webFocus, outlineColor: colors.accentText } as unknown as ViewStyle) : null,
        disabled ? { opacity: 0.45 } : isWeb ? (pressed ? { opacity: 0.88 } : null) : { opacity: fade },
        { transform: [{ scale }] },
      ]}
    >
      {children}
    </AnimatedPressable>
  );
}
