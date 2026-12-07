import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Whether Zeno explains moves and comments on yours. On by default; saved on the device.
const KEY = 'chessverse.coach.v1';
let enabled = true;
let loaded = false;
const listeners = new Set<(v: boolean) => void>();

async function load() {
  if (loaded) return;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw === 'off') enabled = false;
  } catch {
    // keep the default
  }
  loaded = true;
  listeners.forEach((l) => l(enabled));
}

export function setCoachEnabled(value: boolean) {
  enabled = value;
  listeners.forEach((l) => l(value));
  AsyncStorage.setItem(KEY, value ? 'on' : 'off').catch(() => undefined);
}

export function useCoachEnabled(): [boolean, (v: boolean) => void] {
  const [value, setValue] = useState(enabled);
  useEffect(() => {
    listeners.add(setValue);
    load();
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  return [value, setCoachEnabled];
}
