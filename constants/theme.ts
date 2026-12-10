import { Platform } from 'react-native';

export const boardTheme = {
  light: '#F0EAD6',
  dark: '#3A3552',
  selected: '#D9A441',
  lastMove: '#D9A44166',
  legalMoveDot: '#2F9E4499',
  legalCaptureRing: '#C2410C',
  check: '#DC2626',
  whitePiece: '#FFFFFF',
  blackPiece: '#0D0B1A',
  background: '#14122B',
  surface: '#201C3D',
  surfaceBorder: 'rgba(240, 234, 214, 0.12)',
};

// ---------------------------------------------------------------------------------------------------------------------
// App colour themes. The dark palette is the original Chessverse look, value for value; the light palette is the new
// default. Screens never hard-code colours: they read them from `useTheme()` (lib/theme.tsx) so one switch restyles
// the whole app. `boardTheme` above stays for the board itself (squares, highlights, legal-move marks), which keeps
// its own colour themes (lib/boardStyle.ts) in either app theme.
// ---------------------------------------------------------------------------------------------------------------------

export type ThemeName = 'light' | 'dark';

export type Palette = {
  name: ThemeName;
  isDark: boolean;
  /** Screen background. */
  bg: string;
  /** Cards, panels, dialogs. */
  surface: string;
  /** A second, slightly different surface (avatars, raised chips). */
  surfaceAlt: string;
  /** Main text and icons. */
  text: string;
  /** Text that sits on a gold (accent) button. */
  onAccent: string;
  /** Gold used as a fill: buttons, selected states. */
  accent: string;
  /** Gold used as text or a thin icon (darker on the light theme so it stays readable). */
  accentText: string;
  /** Hairline borders around cards. */
  border: string;
  /** Green used as text. */
  successText: string;
  /** Red used as text. */
  dangerText: string;
  /** Dim layer behind dialogs. */
  scrim: string;
  /** The text colour with an opacity: borders, dividers, subtle fills. */
  ink: (alpha: number) => string;
  /** The text colour with an opacity, for text itself (kept readable on the light theme). */
  inkText: (alpha: number) => string;
  /** The gold with an opacity (tinted fills and borders). */
  gold: (alpha: number) => string;
  /** One colour per theme, for the odd value that has no name: dl(darkValue, lightValue). */
  dl: (dark: string, light: string) => string;
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const round3 = (n: number) => Math.round(n * 1000) / 1000;

export const darkPalette: Palette = {
  name: 'dark',
  isDark: true,
  bg: '#14122B',
  surface: '#201C3D',
  surfaceAlt: '#2A2550',
  text: '#F0EAD6',
  onAccent: '#3A3552',
  accent: '#D9A441',
  accentText: '#D9A441',
  border: 'rgba(240, 234, 214, 0.12)',
  successText: '#4ADE80',
  dangerText: '#F87171',
  scrim: 'rgba(10, 8, 24, 0.72)',
  ink: (a) => `rgba(240, 234, 214, ${a})`,
  // Secondary text never gets dimmer than 62% (below that it fails the 4.5:1 readability rule on the dark surfaces).
  inkText: (a) => `rgba(240, 234, 214, ${round3(Math.max(a, 0.62))})`,
  gold: (a) => `rgba(217, 164, 65, ${a})`,
  dl: (dark) => dark,
};

export const lightPalette: Palette = {
  name: 'light',
  isDark: false,
  bg: '#F5F3EE',
  surface: '#FFFFFF',
  surfaceAlt: '#ECE8DE',
  text: '#1C1A38',
  onAccent: '#3A3552',
  accent: '#D9A441',
  accentText: '#8A5D00',
  border: 'rgba(28, 26, 56, 0.14)',
  successText: '#166534',
  dangerText: '#B91C1C',
  scrim: 'rgba(20, 18, 43, 0.5)',
  // Navy ink on a pale page needs a little more opacity than cream on a dark page to look the same.
  ink: (a) => `rgba(28, 26, 56, ${round3(clamp01(a * 1.2))})`,
  inkText: (a) => `rgba(28, 26, 56, ${round3(clamp01(0.5 + a * 0.5))})`,
  gold: (a) => `rgba(217, 164, 65, ${a})`,
  dl: (_dark, light) => light,
};

export const palettes: Record<ThemeName, Palette> = { light: lightPalette, dark: darkPalette };
export const DEFAULT_THEME: ThemeName = 'light';

// Side spacing: phone app gets a little more breathing room; the browser keeps its original spacing.
const isWeb = Platform.OS === 'web';
export const edge = {
  /** Horizontal padding of ordinary screens. */
  screen: isWeb ? 20 : 24,
  /** Horizontal padding of list-style screens (history). */
  tight: isWeb ? 16 : 22,
  /** Horizontal padding around the board screens. */
  game: isWeb ? 16 : 20,
  /** Bottom tab bar padding. */
  tab: isWeb ? 8 : 12,
  /** Total side margin the phone board leaves free. */
  boardGutter: isWeb ? 32 : 40,
};
