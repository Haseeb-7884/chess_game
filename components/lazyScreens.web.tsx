// Web build: the Learn and Puzzles screens (with the puzzle collection and the opening courses, the largest data in
// the app) are separate downloads, fetched when first opened - or earlier, in the background, once the app is idle
// (prefetchLazyScreens). Phones use lazyScreens.tsx, where they are part of the app as usual.
import { useEffect, useState, type ComponentProps, type ComponentType } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { LearnScreen as LearnScreenType } from './LearnScreen';
import type { LearnHubScreen as LearnHubScreenType } from './LearnHubScreen';
import type { OpeningTrainerScreen as OpeningTrainerScreenType } from './OpeningTrainerScreen';
import type { PuzzleScreen as PuzzleScreenType } from './PuzzleScreen';
import { Tap } from './Tap';
import { makeStyles } from '../lib/theme';

// One download for all four screens: they share the puzzle and course data, and separate downloads would make the
// bundler move that shared data back into the first page load.
let pending: Promise<typeof import('./learnScreens')> | null = null;
function loadAll(): Promise<typeof import('./learnScreens')> {
  if (!pending) {
    pending = import('./learnScreens').catch((err: unknown) => {
      pending = null; // let "Try again" start a fresh download
      throw err;
    });
  }
  return pending;
}

const loaders = {
  learn: () => loadAll().then((m) => m.LearnScreen),
  learnHub: () => loadAll().then((m) => m.LearnHubScreen),
  trainer: () => loadAll().then((m) => m.OpeningTrainerScreen),
  puzzles: () => loadAll().then((m) => m.PuzzleScreen),
};

/** Wraps a screen that is downloaded on first use. Blank while it loads; a "Try again" message if the download fails. */
function onDemand<P extends object>(load: () => Promise<ComponentType<P>>, name: string): ComponentType<P> {
  let loaded: ComponentType<P> | null = null;
  function OnDemand(props: P) {
    const [Screen, setScreen] = useState<ComponentType<P> | null>(() => loaded);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      if (Screen || failed) return;
      let alive = true;
      load()
        .then((component) => {
          loaded = component;
          if (alive) setScreen(() => component);
        })
        .catch(() => {
          if (alive) setFailed(true);
        });
      return () => {
        alive = false;
      };
    }, [Screen, failed]);
    if (Screen) return <Screen {...props} />;
    if (failed) return <LoadFailed onRetry={() => setFailed(false)} />;
    return <View style={styles.fill} />;
  }
  OnDemand.displayName = `OnDemand(${name})`;
  return OnDemand;
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    box: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
    text: { color: colors.text, fontSize: 15, textAlign: 'center' },
    button: { backgroundColor: colors.accent, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 12 },
    buttonText: { color: colors.onAccent, fontSize: 15, fontWeight: '700' },
  })
);

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const s = useStyles();
  return (
    <View style={s.box}>
      <Text style={s.text}>This page could not be loaded. Check your connection.</Text>
      <Tap style={s.button} onPress={onRetry}>
        <Text style={s.buttonText}>Try again</Text>
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });

export const LearnScreen = onDemand<ComponentProps<typeof LearnScreenType>>(loaders.learn, 'LearnScreen');
export const LearnHubScreen = onDemand<ComponentProps<typeof LearnHubScreenType>>(loaders.learnHub, 'LearnHubScreen');
export const OpeningTrainerScreen = onDemand<ComponentProps<typeof OpeningTrainerScreenType>>(
  loaders.trainer,
  'OpeningTrainerScreen'
);
export const PuzzleScreen = onDemand<ComponentProps<typeof PuzzleScreenType>>(loaders.puzzles, 'PuzzleScreen');

/** Fetches the screens in the background so opening them later is instant. A failure here is harmless. */
export function prefetchLazyScreens(): void {
  loadAll().catch(() => {});
}
