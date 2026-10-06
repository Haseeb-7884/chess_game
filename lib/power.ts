import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

// Battery awareness. When the phone is in Low Power Mode / Battery Saver, or is below 20% and not
// charging, the app trades a little polish for battery: slower background polling, a shorter
// computer-thinking budget, no screen transition animation.
//
// expo-battery is loaded defensively: if the native module is missing from the installed build
// (an old dev build that has not been rebuilt yet) the app simply behaves as "not in power saver".

type BatteryModule = {
  getPowerStateAsync: () => Promise<{ batteryLevel: number; batteryState: number; lowPowerMode: boolean }>;
  addLowPowerModeListener: (l: (e: { lowPowerMode: boolean }) => void) => { remove: () => void };
  addBatteryLevelListener: (l: (e: { batteryLevel: number }) => void) => { remove: () => void };
  addBatteryStateListener: (l: (e: { batteryState: number }) => void) => { remove: () => void };
};

let Battery: BatteryModule | null = null;
if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Battery = require('expo-battery') as BatteryModule;
  } catch {
    Battery = null;
  }
}

const LOW_LEVEL = 0.2;
const CHARGING = 2;
const FULL = 3;

let saver = false;
let lowPowerMode = false;
let level = -1; // -1 = unknown
let batteryState = 0;
const listeners = new Set<(v: boolean) => void>();
let started = false;

function recompute() {
  const charging = batteryState === CHARGING || batteryState === FULL;
  const next = lowPowerMode || (level >= 0 && level < LOW_LEVEL && !charging);
  if (next !== saver) {
    saver = next;
    listeners.forEach((l) => l(saver));
  }
}

async function refresh() {
  if (!Battery) return;
  try {
    const s = await Battery.getPowerStateAsync();
    lowPowerMode = !!s.lowPowerMode;
    level = typeof s.batteryLevel === 'number' ? s.batteryLevel : -1;
    batteryState = s.batteryState ?? 0;
    recompute();
  } catch {
    // Not available on this device - stay in normal mode.
  }
}

function start() {
  if (started || !Battery) return;
  started = true;
  refresh();
  try {
    Battery.addLowPowerModeListener((e) => {
      lowPowerMode = !!e.lowPowerMode;
      recompute();
    });
    Battery.addBatteryLevelListener((e) => {
      level = e.batteryLevel;
      recompute();
    });
    Battery.addBatteryStateListener((e) => {
      batteryState = e.batteryState;
      recompute();
    });
  } catch {
    // Listener APIs unavailable - the foreground refresh below still keeps it roughly current.
  }
  AppState.addEventListener('change', (s) => {
    if (s === 'active') refresh();
  });
}

/** Current power-saver state (for code that is not a component). */
export function isPowerSaver(): boolean {
  start();
  return saver;
}

/** True while the device is in Low Power Mode or running low on battery (and not charging). */
export function usePowerSaver(): boolean {
  const [value, setValue] = useState(isPowerSaver());
  useEffect(() => {
    start();
    setValue(saver);
    listeners.add(setValue);
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  return value;
}
