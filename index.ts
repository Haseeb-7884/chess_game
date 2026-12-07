import { registerRootComponent } from 'expo';
import { LogBox } from 'react-native';

import App from './App';

// Development only (LogBox does nothing in a release build): React Native's touch tracker logs these two messages when
// Android's own screenshot gesture or a system swipe cancels a touch halfway - the app never sees the start or the end.
// They are harmless and not caused by the app's code, but the on-screen toast hides the bottom tab bar while testing.
LogBox.ignoreLogs([
  'Ended a touch event which was not counted in `trackedTouchCount`',
  'Cannot record touch end without a touch start',
]);

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
