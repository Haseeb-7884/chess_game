// Keeps the Java classes that LiveKit's WebRTC library looks up by name when its native code loads.
//
// Release builds (EAS preview and production) shrink and rename Java/Kotlin code with R8: Expo turns it on with
// android.enableMinifyInReleaseBuilds=true. @livekit/react-native-webrtc ships the rule "-keep class org.jni_zero.**",
// but LiveKit's WebRTC build moved that package to livekit.org.jni_zero, so the rule misses it. R8 then removes
// livekit.org.jni_zero.JniInit and the native library stops the app while it loads, the moment the app opens
// (Firebase Test Lab, 10 Dec 2026: "ClassNotFoundException: livekit.org.jni_zero.JniInit", then SIGTRAP in
// libjingle_peerconnection_so.so). These rules keep every class the video libraries reach from native code.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const START = '# >>> chessverse: LiveKit / WebRTC keep rules';
const END = '# <<< chessverse: LiveKit / WebRTC keep rules';
const RULES = [
  START,
  '-keep class livekit.org.** { *; }',
  '-keep class io.livekit.** { *; }',
  '-keep class com.livekit.** { *; }',
  '-keep class com.oney.WebRTCModule.** { *; }',
  END,
].join('\n');

module.exports = function withWebRTCKeepRules(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      if (!current.includes(START)) {
        fs.writeFileSync(file, `${current.replace(/\s*$/, '')}\n\n${RULES}\n`);
      }
      return cfg;
    },
  ]);
};
