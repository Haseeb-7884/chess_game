// Builds on app.json (Expo passes it in as `config`). Two jobs:
//
//  1. Switch on the live video / voice native pieces when - and only when - their packages are installed. Without them
//     (a fresh checkout before `npm install`, or plain Expo Go) the config is exactly app.json, so nothing breaks.
//  2. Keep the Android permission list as short as possible for Google Play. Camera and microphone stay (they are
//     requested at run time only after the player taps the button - lib/media/permissions.ts); the extras that the
//     video library and Expo's defaults add, and the app never uses, are removed.
function installed(name) {
  try {
    require.resolve(name);
    return true;
  } catch {
    return false;
  }
}

module.exports = ({ config }) => {
  const plugins = [...(config.plugins ?? [])];
  const blocked = [...(config.android?.blockedPermissions ?? [])];

  if (installed('@livekit/react-native-expo-plugin') && installed('@livekit/react-native-webrtc')) {
    // Sets up LiveKit's Android audio type / iOS app delegate hooks. Screen sharing stays off.
    plugins.push(['@livekit/react-native-expo-plugin', { android: { audioType: 'communication', enableScreenShareService: false } }]);
    // Removes the screen-share foreground service the library declares (see plugins/withLeanWebRTC.js).
    plugins.push('./plugins/withLeanWebRTC');
    // Stops R8 (on in release builds) from stripping Java classes the WebRTC native code looks up while loading.
    // Without it every preview/store build crashes on launch (see plugins/withWebRTCKeepRules.js).
    plugins.push('./plugins/withWebRTCKeepRules');
    blocked.push('android.permission.FOREGROUND_SERVICE', 'android.permission.BLUETOOTH', 'android.permission.BLUETOOTH_ADMIN');
  }

  // Camera and microphone are optional hardware: without this Play assumes every user needs them and hides the app
  // from devices that have none, although Zeno, puzzles and chat work without.
  plugins.push('./plugins/withOptionalHardware');

  // Optional lean first release: building with EXPO_PUBLIC_MEDIA_ENABLED=false removes live video / voice from the app
  // (lib/media/index.ts), so it also stops asking Android for the microphone. Camera stays for scanning invite QR codes.
  if (process.env.EXPO_PUBLIC_MEDIA_ENABLED === 'false') blocked.push('android.permission.RECORD_AUDIO');

  // Store builds only (the development client needs the overlay permission for its debug menu).
  if (process.env.EAS_BUILD_PROFILE === 'production') {
    blocked.push(
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE'
    );
  }

  return {
    ...config,
    plugins,
    android: { ...config.android, blockedPermissions: Array.from(new Set(blocked)) },
  };
};
