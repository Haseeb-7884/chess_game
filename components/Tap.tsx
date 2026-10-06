import type { ReactNode } from 'react';
import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { boardTheme } from '../constants/theme';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  /** Extra style while the mouse is over it (browser only). */
  hoverStyle?: StyleProp<ViewStyle>;
  /** Scale while pressed. 1 disables the squish. */
  pressScale?: number;
  children?: ReactNode;
};

const isWeb = Platform.OS === 'web';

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

// Web-only styling the RN types don't know about (cursor, CSS transitions).
const webBase = isWeb
  ? ({
      cursor: 'pointer',
      transitionProperty: 'background-color, border-color, opacity, transform',
      transitionDuration: '140ms',
    } as unknown as ViewStyle)
  : null;
const webFocus = {
  outlineStyle: 'solid',
  outlineWidth: 2,
  outlineColor: boardTheme.selected,
  outlineOffset: 2,
} as unknown as ViewStyle;

/**
 * The app's pressable: a press "squish" on touch screens, a hover highlight (with a smooth CSS
 * transition) and a visible keyboard-focus ring in the browser. Use it for any tappable surface so
 * everything feels alike.
 */
export function Tap({ style, hoverStyle, pressScale = 0.97, disabled, children, ...rest }: Props) {
  return (
    <Pressable
      {...rest}
      disabled={disabled}
      style={(state) => {
        const s = state as typeof state & { hovered?: boolean; focused?: boolean };
        return [
          webBase,
          style,
          s.hovered && !disabled ? hoverStyle : null,
          s.focused && isWeb && keyboardModality ? webFocus : null,
          disabled ? { opacity: 0.45 } : null,
          s.pressed && pressScale !== 1 && !disabled ? { transform: [{ scale: pressScale }] } : null,
        ] as StyleProp<ViewStyle>;
      }}
    >
      {children}
    </Pressable>
  );
}
