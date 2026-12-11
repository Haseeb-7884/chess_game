// The Learn and Puzzles screens. On phones they are part of the app as usual. The web build loads them only when
// they are first opened (lazyScreens.web.tsx), which makes the first page load smaller.
export { LearnScreen } from './LearnScreen';
export { LearnHubScreen } from './LearnHubScreen';
export { OpeningTrainerScreen } from './OpeningTrainerScreen';
export { PuzzleScreen } from './PuzzleScreen';

/** Web only: fetch those screens in the background once the app is idle. Nothing to do on phones. */
export function prefetchLazyScreens(): void {}
