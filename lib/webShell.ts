import { Platform } from 'react-native';
import { DEFAULT_THEME, palettes } from '../constants/theme';
import { THEME_STORAGE_KEY } from './theme';

// Browser-only setup that makes the web build behave like an app on a phone:
//  - the page is exactly as tall as the *visible* screen (mobile Safari's toolbar no longer
//    hides the bottom buttons / tab bar),
//  - "Add to Home Screen" opens it full-screen with no browser chrome,
//  - the browser's own swipe-back is wired to the app's back button (see useBrowserBack).
// Nothing here runs on iOS/Android builds.

// The page colour before the app's own theme provider has started: the saved theme (or the default light one), so the
// very first paint already matches and nothing flashes dark. The provider takes over once it runs (lib/theme.tsx).
function initialPalette() {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return palettes[saved];
  } catch {
    // storage blocked: fall through to the default
  }
  return palettes[DEFAULT_THEME];
}
let ready = false;

function setMeta(name: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function isStandalone(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return !!nav.standalone || !!window.matchMedia?.('(display-mode: standalone)').matches;
}

export function setupWebShell(): void {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || ready) return;
  ready = true;

  const viewport = document.head.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (viewport && !viewport.content.includes('viewport-fit')) {
    viewport.content = `${viewport.content}, viewport-fit=cover`;
  }
  const palette = initialPalette();
  const BG = palette.bg;
  setMeta('theme-color', BG);
  setMeta('apple-mobile-web-app-capable', 'yes');
  setMeta('mobile-web-app-capable', 'yes');
  setMeta('apple-mobile-web-app-status-bar-style', palette.isDark ? 'black-translucent' : 'default');
  setMeta('apple-mobile-web-app-title', 'Chessverse');

  const style = document.createElement('style');
  style.id = 'cv-shell';
  style.textContent = `
    html, body { height: 100%; margin: 0; background: ${BG}; overscroll-behavior: none; }
    body { position: fixed; top: 0; left: 0; right: 0; bottom: 0; width: 100%; overflow: hidden;
      -webkit-text-size-adjust: 100%; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
    #root { height: var(--app-h, 100%) !important; }
  `;
  document.head.appendChild(style);

  // Track the visible height (changes when mobile browsers show/hide their toolbars or rotate).
  const apply = () => {
    const h = window.visualViewport?.height ?? window.innerHeight;
    document.documentElement.style.setProperty('--app-h', `${Math.round(h)}px`);
  };
  apply();
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', apply);
  window.visualViewport?.addEventListener('resize', apply);
}
