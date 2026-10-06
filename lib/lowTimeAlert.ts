import { AppState, Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

let player: AudioPlayer | null = null;
let audioModeSet = false;

async function ensureAudioMode(): Promise<void> {
  if (audioModeSet) return;
  audioModeSet = true;
  try {
    // A short game cue must never take over the phone's audio: it respects the silent switch, mixes
    // with music/podcasts instead of pausing them, and never records or keeps playing in the background.
    await setAudioModeAsync({
      playsInSilentMode: false,
      interruptionMode: 'mixWithOthers',
      allowsRecording: false,
      shouldPlayInBackground: false,
    });
  } catch {
    // Audio mode is a nicety; the beep still works with the defaults.
  }
}

function getPlayer(): AudioPlayer {
  if (!player) player = createAudioPlayer(require('../assets/low_time.wav'));
  return player;
}

/** Releases the audio resources (called when the game screen goes away). */
export function releaseLowTimeAlert(): void {
  try {
    player?.remove();
  } catch {
    // ignore
  }
  player = null;
}

/** Low-time warning cue: a short haptic buzz (native) plus a three-note beep when sound is on. */
export async function playLowTimeAlert(soundOn: boolean): Promise<void> {
  // No cue while the app is not on screen (another app, a phone call, locked): nobody is looking.
  if (AppState.currentState === 'background') return;
  try {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }
    if (!soundOn) return;
    await ensureAudioMode();
    const p = getPlayer();
    await p.seekTo(0);
    p.play();
  } catch (err) {
    // A failed alert must never affect the game.
    console.warn('Low-time alert failed:', err instanceof Error ? err.message : err);
  }
}
