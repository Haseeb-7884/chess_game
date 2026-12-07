import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

// Makes the browser's own back control (the swipe-from-edge gesture on phones, the Back button on
// desktop) step back through the app instead of leaving the site. One extra history entry is kept
// behind the page; every back press lands on it, we handle it in-app, then re-arm it. Only when the
// app has nothing left to go back to (Home) do we let the browser actually leave.
export function useBrowserBack(screenKey: string, handler: () => boolean): void {
  const ref = useRef(handler);
  ref.current = handler;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (window.history.state?.cv !== 'buffer') window.history.pushState({ cv: 'buffer' }, '');
  }, [screenKey]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onPop = () => {
      if (ref.current()) window.history.pushState({ cv: 'buffer' }, '');
      else window.history.back();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
}
