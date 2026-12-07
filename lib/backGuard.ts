import { useEffect, useRef } from 'react';

// The Android back button, the browser's back gesture and the edge swipe are all handled in one
// place (App.tsx). A screen that needs to intercept "back" (a live game, a lesson, a sub-menu)
// registers a guard here; guards run from the most recently opened screen down, and the first one
// that returns true consumes the press.

const stack: Array<() => boolean> = [];

export function runBackGuard(): boolean {
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i]()) return true;
  }
  return false;
}

export function useBackGuard(handler: (() => boolean) | null): void {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const wrapper = () => (ref.current ? ref.current() : false);
    stack.push(wrapper);
    return () => {
      const i = stack.indexOf(wrapper);
      if (i >= 0) stack.splice(i, 1);
    };
  }, []);
}
