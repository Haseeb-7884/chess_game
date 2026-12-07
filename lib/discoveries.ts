import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { OPENINGS } from './openings';

/** Openings and formations the player has met while playing the computer (saved on the device). */
export type Discoveries = Record<string, { first: number; count: number }>;

const KEY = 'chessverse.discoveries.v1';
let cache: Discoveries = {};
let loaded = false;
let loading: Promise<void> | null = null;
const listeners = new Set<(d: Discoveries) => void>();

function emit() {
  const snapshot = { ...cache };
  listeners.forEach((l) => l(snapshot));
}

export function loadDiscoveries(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (!loading) {
    loading = AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) {
          try {
            cache = { ...JSON.parse(raw), ...cache };
          } catch {
            // damaged data: start fresh
          }
        }
      })
      .catch(() => undefined)
      .then(() => {
        loaded = true;
        emit();
      });
  }
  return loading;
}

/** Records that a lesson was met in a game. Resolves true the very first time ever. */
export async function recordDiscovery(id: string): Promise<boolean> {
  await loadDiscoveries();
  const prev = cache[id];
  cache = { ...cache, [id]: { first: prev?.first ?? Date.now(), count: (prev?.count ?? 0) + 1 } };
  emit();
  AsyncStorage.setItem(KEY, JSON.stringify(cache)).catch(() => undefined);
  return !prev;
}

export function useDiscoveries(): { discovered: Discoveries; unlockedCount: number } {
  const [discovered, setDiscovered] = useState<Discoveries>(cache);
  useEffect(() => {
    listeners.add(setDiscovered);
    loadDiscoveries();
    return () => {
      listeners.delete(setDiscovered);
    };
  }, []);
  // "Minor" openings (Open Game, Queen's Pawn) are collected silently and don't count toward the total.
  const countable = new Set(OPENINGS.filter((l) => !l.minor).map((l) => l.id));
  const unlockedCount = Object.keys(discovered).filter((id) => countable.has(id)).length;
  return { discovered, unlockedCount };
}
