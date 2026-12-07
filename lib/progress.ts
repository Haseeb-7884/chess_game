import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** What the learner has done in Learn: opening lines finished and puzzles solved (saved on the device). */
export type PuzzleRecord = { solved: boolean; attempts: number; hints: number; first: number };
export type Progress = {
  lines: Record<string, { count: number; last: number }>;
  puzzles: Record<string, PuzzleRecord>;
};

const KEY = 'chessverse.learn.v1';
let state: Progress = { lines: {}, puzzles: {} };
let loaded = false;
let loading: Promise<void> | null = null;
const listeners = new Set<(p: Progress) => void>();

const emit = () => listeners.forEach((l) => l(state));
const save = () => AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => undefined);

export function loadProgress(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (!loading) {
    loading = AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) {
          try {
            const saved = JSON.parse(raw) as Partial<Progress>;
            state = { lines: { ...saved.lines, ...state.lines }, puzzles: { ...saved.puzzles, ...state.puzzles } };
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

export async function markLine(id: string): Promise<void> {
  await loadProgress();
  const prev = state.lines[id];
  state = { ...state, lines: { ...state.lines, [id]: { count: (prev?.count ?? 0) + 1, last: Date.now() } } };
  emit();
  save();
}

/** Records one finished attempt at a puzzle. A puzzle stays "solved" once it has been solved. */
export async function markPuzzle(id: string, result: { solved: boolean; hints: number }): Promise<void> {
  await loadProgress();
  const prev = state.puzzles[id];
  state = {
    ...state,
    puzzles: {
      ...state.puzzles,
      [id]: {
        solved: (prev?.solved ?? false) || result.solved,
        attempts: (prev?.attempts ?? 0) + 1,
        hints: (prev?.hints ?? 0) + result.hints,
        first: prev?.first ?? Date.now(),
      },
    },
  };
  emit();
  save();
}

export function useProgress(): Progress {
  const [p, setP] = useState(state);
  useEffect(() => {
    listeners.add(setP);
    loadProgress();
    return () => {
      listeners.delete(setP);
    };
  }, []);
  return p;
}
