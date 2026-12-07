import { Platform, useWindowDimensions } from 'react-native';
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
  headerHeight: number;
};

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export const WEB_HEADER_HEIGHT = 64;
export const SIDE_PANEL_WIDTH = 340;

export function useLayout(reserve = 0): Layout {
  const { width, height } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const shell = isWeb && width >= 700;
  const wide = isWeb && width >= 900;
  const headerHeight = shell ? WEB_HEADER_HEIGHT : 0;
  const availableHeight = height - headerHeight;

  let boardSize: number;
  if (wide) {
    // Board plus the two player bars must fit vertically; the side panel takes a fixed column.
    boardSize = clamp(Math.min(availableHeight - 64 * 2 - 72, width - SIDE_PANEL_WIDTH - 112, 720), 320, 720);
  } else if (shell) {
    boardSize = clamp(Math.min(width - 64, 480, availableHeight - 360), 280, 480);
  } else {
    // Phones (native and narrow web). Identical to the original sizing on normal phones; only
    // very short screens get a slightly smaller board so nothing is pushed off-screen.
    boardSize = Math.min(width - edge.boardGutter, 400, Math.max(height < 680 ? 205 : 240, height - 370 - reserve));
  }

  return { width, height, isWeb, shell, wide, boardSize: Math.floor(boardSize / 8) * 8, headerHeight };
}
