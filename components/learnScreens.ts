// The Learn and Puzzles screens in one module, so the web build fetches them as a single download
// (components/lazyScreens.web.tsx). Phones import the screens directly (components/lazyScreens.tsx).
export { LearnScreen } from './LearnScreen';
export { LearnHubScreen } from './LearnHubScreen';
export { OpeningTrainerScreen } from './OpeningTrainerScreen';
export { PuzzleScreen } from './PuzzleScreen';
