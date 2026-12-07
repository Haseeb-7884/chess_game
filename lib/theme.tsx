import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { DEFAULT_THEME, palettes, type Palette, type ThemeName } from '../constants/theme';

// One place decides the colours of the whole app. The choice is saved on the device (key below), so it survives
// restarts; a player who never touches the switch gets the light theme.
//
// How a switch stays smooth: every screen reads its colours through React context, so changing the theme is ONE state
// change - React repaints everything that shows a colour in the same frame. Nothing is remounted, so a running game,
// a half-typed message or a scroll position is untouched.

export const THEME_STORAGE_KEY = 'chessverse.theme.v1';

type ThemeContextValue = {
  palette: Palette;
  name: ThemeName;
  setName: (name: ThemeName) => void;
  toggle: () => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  palette: palettes[DEFAULT_THEME],
  name: DEFAULT_THEME,
  setName: () => {},
  toggle: () => {},
});

function asThemeName(value: unknown): ThemeName | null {
  return value === 'light' || value === 'dark' ? value : null;
}

/** Browser only: the saved choice can be read at once, so the very first frame already has the right colours. */
function readSavedSync(): ThemeName | null {
  if (Platform.OS !== 'web') return null;
  try {
    return asThemeName(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Browser only: the page behind the app (shown while it loads, on overscroll, and in the browser's own chrome). */
function applyToPage(palette: Palette) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.backgroundColor = palette.bg;
  root.style.colorScheme = palette.isDark ? 'dark' : 'light';
  root.setAttribute('data-theme', palette.name);
  if (document.body) document.body.style.backgroundColor = palette.bg;
  const setMeta = (name: string, content: string) => {
    let el = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute('name', name);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };
  setMeta('theme-color', palette.bg);
  setMeta('color-scheme', palette.isDark ? 'dark' : 'light');
  // iPhone home-screen app: dark text on the light page, light text on the dark page.
  setMeta('apple-mobile-web-app-status-bar-style', palette.isDark ? 'black-translucent' : 'default');
}

/**
 * Browser only. Buttons and cards fade their colours over ~140 ms (hover effect), so without this they would trail
 * behind the rest of the page for a few frames when the theme changes. For two frames, switch the fades off.
 */
function freezeTransitions() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-switching', '');
  requestAnimationFrame(() => requestAnimationFrame(() => root.removeAttribute('data-switching')));
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // null = still reading the saved choice (phones only; it takes a few milliseconds). Nothing is drawn until it is
  // known, so a player who chose dark never sees a light flash first.
  const [name, setNameState] = useState<ThemeName | null>(() => (Platform.OS === 'web' ? (readSavedSync() ?? DEFAULT_THEME) : null));

  useEffect(() => {
    if (name !== null) return;
    let alive = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((saved) => {
        if (alive) setNameState(asThemeName(saved) ?? DEFAULT_THEME);
      })
      .catch(() => {
        if (alive) setNameState(DEFAULT_THEME);
      });
    return () => {
      alive = false;
    };
  }, [name]);

  // Two browser tabs of the same site stay in step.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== THEME_STORAGE_KEY) return;
      const next = asThemeName(e.newValue);
      if (next) {
        freezeTransitions();
        setNameState(next);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const palette = palettes[name ?? DEFAULT_THEME];
  // Layout effect: the page background and browser chrome change in the same frame as the app itself.
  useLayoutEffect(() => {
    if (name !== null) applyToPage(palette);
  }, [name, palette]);

  const current = useRef<ThemeName>(name ?? DEFAULT_THEME);
  current.current = name ?? DEFAULT_THEME;
  const setName = useCallback((next: ThemeName) => {
    if (next === current.current) return;
    current.current = next;
    freezeTransitions();
    setNameState(next);
    AsyncStorage.setItem(THEME_STORAGE_KEY, next).catch(() => {});
  }, []);
  const toggle = useCallback(() => setName(current.current === 'dark' ? 'light' : 'dark'), [setName]);

  const value = useMemo<ThemeContextValue>(() => ({ palette, name: name ?? DEFAULT_THEME, setName, toggle }), [palette, name, setName, toggle]);

  if (name === null) return null;
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** The colours of the current theme. */
export function useTheme(): Palette {
  return useContext(ThemeContext).palette;
}

/**
 * Which chess-piece colour to use for a decorative icon that sits on a pale or dark tile:
 * white pieces pop on the dark theme, black pieces pop on the light theme.
 */
export function useIconSide(): 'w' | 'b' {
  return useContext(ThemeContext).palette.isDark ? 'w' : 'b';
}

/** Which theme is on, and how to change it. */
export function useThemeControls(): { name: ThemeName; isDark: boolean; setName: (name: ThemeName) => void; toggle: () => void } {
  const { name, setName, toggle } = useContext(ThemeContext);
  return { name, isDark: name === 'dark', setName, toggle };
}

type Styles = ReturnType<typeof StyleSheet.create>;

/**
 * Styles that depend on the theme. Write the usual StyleSheet, but as a function of the palette:
 *
 *   const useStyles = makeStyles((colors) => StyleSheet.create({ card: { backgroundColor: colors.surface } }));
 *   ...
 *   const styles = useStyles();   // first line of a component
 *
 * One StyleSheet is built per theme (the first time that theme is used) and then reused by every component, so
 * switching themes allocates nothing new after the first switch.
 */
export function makeStyles<T extends Styles>(factory: (colors: Palette) => T): () => T {
  const cache = new Map<Palette, T>();
  return function useStyles(): T {
    const colors = useTheme();
    let sheet = cache.get(colors);
    if (!sheet) {
      sheet = factory(colors);
      cache.set(colors, sheet);
    }
    return sheet;
  };
}
