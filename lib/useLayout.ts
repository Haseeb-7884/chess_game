import { useContext } from 'react';
import { Platform, StyleSheet, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { edge } from '../constants/theme';

export type Layout = {
  width: number;
  height: number;
  isWeb: boolean;
  /** Web at tablet width or wider: show the top navigation bar + centered page. */
  shell: boolean;
  /** Web at desktop width: side-by-side game layout, two-column home. */
  wide: boolean;
  /** Pixel size of the chess board that fits this window (phone sizing is unchanged from before). */
  boardSize: number;
  /** Desktop browser window that is not very tall: the player bars and paddings shrink so the board can be bigger. */
  compact: boolean;
  /** Width of the game side panel (wider on big screens). */
  sidePanelWidth: number;
  headerHeight: number;
};

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export const WEB_HEADER_HEIGHT = 64;
export const SIDE_PANEL_WIDTH = 340;

/**
 * Height the app can really use: the window minus the status bar and the phone's navigation bar. Android draws the app
 * edge-to-edge (behind both bars) and the root SafeAreaView pads them away, so sizes worked out from the raw window
 * height came out about 80 px too big and pushed the bottom buttons of a game off the screen.
 * Works outside a SafeAreaProvider too (then nothing is subtracted).
 */
export function useUsableHeight(): number {
  const { height } = useWindowDimensions();
  const insets = useContext(SafeAreaInsetsContext);
  return insets ? Math.max(0, height - insets.top - insets.bottom) : height;
}

export function useLayout(reserve = 0): Layout {
  const { width } = useWindowDimensions();
  const height = useUsableHeight();
  const isWeb = Platform.OS === 'web';
  const shell = isWeb && width >= 700;
  const wide = isWeb && width >= 900;
  const headerHeight = shell ? WEB_HEADER_HEIGHT : 0;
  const availableHeight = height - headerHeight;

  const compact = wide && availableHeight < 840;
  const sidePanelWidth = wide && width >= 1280 ? 400 : SIDE_PANEL_WIDTH;

  let boardSize: number;
  if (wide) {
    // Board plus the two player bars and the page padding must fit vertically (bars are ~72 px each, or ~56 px when compact);
    // the side panel takes its own column.
    boardSize = clamp(Math.min(availableHeight - (compact ? 132 : 184), width - sidePanelWidth - 120, 720), 320, 720);
  } else if (shell) {
    boardSize = clamp(Math.min(width - 64, 480, availableHeight - 360), 280, 480);
  } else {
    // Phones (native and narrow web). Identical to the original sizing on normal phones; only
    // very short screens get a slightly smaller board so nothing is pushed off-screen.
    boardSize = Math.min(width - edge.boardGutter, 400, Math.max(height < 680 ? 205 : 240, height - 370 - reserve));
  }

  return { width, height, isWeb, shell, wide, boardSize: Math.floor(boardSize / 8) * 8, compact, sidePanelWidth, headerHeight };
}

const formStyles = StyleSheet.create({
  column: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  // A scroll area that is only as tall as its content (so the button below it sits right under the form) but still shrinks
  // and scrolls when the window is short.
  hug: { flex: undefined, flexGrow: 0, flexShrink: 1, flexBasis: 'auto' },
});

/**
 * Browser-only helpers for the setup / form screens: a centred 640 px column and a content-height scroll area.
 * Both are undefined on phones and native, so those layouts stay exactly as they were.
 */
export function useFormLayout(): { shell: boolean; column: StyleProp<ViewStyle>; hug: StyleProp<ViewStyle> } {
  const { shell } = useLayout();
  return { shell, column: shell ? formStyles.column : undefined, hug: shell ? formStyles.hug : undefined };
}
