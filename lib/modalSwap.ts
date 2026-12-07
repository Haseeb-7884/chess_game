import { Platform } from 'react-native';

/**
 * Run `show` once the Modal that is closing has gone. iPhones cannot present a new Modal in the same moment another
 * one is being dismissed - the new one silently never appears, which looks like a button that does nothing.
 * (The browser has no such limit.)
 */
export function afterModalClose(show: () => void): void {
  if (Platform.OS === 'web') show();
  else setTimeout(show, 350);
}
