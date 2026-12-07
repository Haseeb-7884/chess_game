import { useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

/**
 * App lifecycle helpers. 'active' = in the foreground and visible. 'inactive' (iOS) is the brief state
 * during an incoming-call banner, the app switcher or Control Centre; 'background' means the user is
 * in another app, on a call screen, or the phone is locked. (On the web: tab visible / hidden.)
 */
export function useAppState(): AppStateStatus {
  const [state, setState] = useState<AppStateStatus>((AppState.currentState ?? 'active') as AppStateStatus);
  useEffect(() => {
    const sub = AppState.addEventListener('change', setState);
    return () => sub.remove();
  }, []);
  return state;
}

/**
 * True while the app is in the foreground. iOS's brief 'inactive' state (call banner, Control
 * Centre, a permission dialog) still counts as foreground so timers don't stop and restart for a
 * glance; only a real 'background' (another app, a call in progress, a locked phone) pauses work.
 */
export function useAppActive(): boolean {
  return useAppState() !== 'background';
}

/**
 * Runs `onResume` every time the app comes back to the foreground (after a call, another app, a lock
 * screen, or a hidden browser tab). `onLeave` runs when it goes to the background.
 */
export function useAppLifecycle(onResume: () => void, onLeave?: () => void): void {
  const resumeRef = useRef(onResume);
  const leaveRef = useRef(onLeave);
  resumeRef.current = onResume;
  leaveRef.current = onLeave;

  useEffect(() => {
    let previous: AppStateStatus = (AppState.currentState ?? 'active') as AppStateStatus;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && previous !== 'active') resumeRef.current();
      if (next === 'background' && previous !== 'background') leaveRef.current?.();
      previous = next;
    });
    return () => sub.remove();
  }, []);
}
