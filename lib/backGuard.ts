import { useEffect, useRef } from 'react';

// The Android hardware back button is handled in one place (App.tsx). A screen that needs to
// intercept it (a live game, for example) registers a guard here; the guard returns true when it
// consumed the press.

let guard: (() => boolean) | null = null;

export function runBackGuard(): boolean {
  return guard ? guard() : false;
}

export function useBackGuard(handler: (() => boolean) | null): void {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const wrapper = () => (ref.current ? ref.current() : false);
    guard = wrapper;
    return () => {
      if (guard === wrapper) guard = null;
    };
  }, []);
}
