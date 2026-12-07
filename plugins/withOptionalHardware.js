// Marks the camera and microphone as OPTIONAL hardware in the Android manifest.
//
// The CAMERA and RECORD_AUDIO permissions make Google Play assume the app cannot run without a camera and a microphone,
// and it then hides the app from every phone, tablet or Chromebook that lacks one. Chessverse works without them (Zeno,
// puzzles, learning, chat, reactions), so they are declared as not required.
const { withAndroidManifest } = require('expo/config-plugins');

const FEATURES = ['android.hardware.camera', 'android.hardware.camera.autofocus', 'android.hardware.microphone'];

module.exports = function withOptionalHardware(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    const list = manifest['uses-feature'] || [];
    for (const name of FEATURES) {
      const existing = list.find((f) => f.$ && f.$['android:name'] === name);
      if (existing) existing.$['android:required'] = 'false';
      else list.push({ $: { 'android:name': name, 'android:required': 'false' } });
    }
    manifest['uses-feature'] = list;
    return cfg;
  });
};
