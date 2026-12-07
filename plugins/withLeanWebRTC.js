// Trims what the WebRTC libraries add to the Android manifest so the app asks Google Play for as little as possible.
//
// @livekit/react-native-webrtc declares a screen-sharing foreground service (mediaProjection) that Chessverse never
// uses; keeping it would trigger Play Console's foreground-service declaration review for nothing. We remove it, and
// the permissions only that service / Bluetooth routing need (see app.config.js blockedPermissions).
const { withAndroidManifest } = require('expo/config-plugins');

const REMOVE_SERVICES = ['com.oney.WebRTCModule.MediaProjectionService'];

module.exports = function withLeanWebRTC(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$ = manifest.$ || {};
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const app = manifest.application && manifest.application[0];
    if (!app) return cfg;
    const keep = (app.service || []).filter((s) => !REMOVE_SERVICES.includes(s.$ && s.$['android:name']));
    app.service = keep.concat(REMOVE_SERVICES.map((name) => ({ $: { 'android:name': name, 'tools:node': 'remove' } })));
    return cfg;
  });
};
