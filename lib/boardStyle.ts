import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type BoardStyle = { id: string; name: string; light: string; dark: string };

// Board colour themes. (The piece set is the same for all of them.)
export const BOARD_STYLES: BoardStyle[] = [
  { id: 'classic', name: 'Classic', light: '#F0EAD6', dark: '#3A3552' },
  { id: 'walnut', name: 'Walnut', light: '#F0D9B5', dark: '#B58863' },
  { id: 'forest', name: 'Forest', light: '#EEEED2', dark: '#769656' },
  { id: 'ocean', name: 'Ocean', light: '#DCE9F2', dark: '#4A6C8C' },
  { id: 'slate', name: 'Slate', light: '#D9D9DE', dark: '#6B7080' },
];

const KEY = 'chessverse.boardStyle.v1';
let current: BoardStyle = BOARD_STYLES[0];
const listeners = new Set<(s: BoardStyle) => void>();

export function getBoardStyle(): BoardStyle {
  return current;
}

export function setBoardStyle(id: string): void {
  const next = BOARD_STYLES.find((s) => s.id === id) ?? BOARD_STYLES[0];
  current = next;
  listeners.forEach((l) => l(next));
  AsyncStorage.setItem(KEY, next.id).catch(() => {});
}

/** Restores the saved choice (call once at app start). */
export async function loadBoardStyle(): Promise<void> {
  try {
    const id = await AsyncStorage.getItem(KEY);
    if (id && id !== current.id) {
      current = BOARD_STYLES.find((s) => s.id === id) ?? current;
      listeners.forEach((l) => l(current));
    }
  } catch {
    /* keep the default */
  }
}

export function useBoardStyle(): BoardStyle {
  const [style, setStyle] = useState(current);
  useEffect(() => {
    listeners.add(setStyle);
    setStyle(current);
    return () => {
      listeners.delete(setStyle);
    };
  }, []);
  return style;
}
