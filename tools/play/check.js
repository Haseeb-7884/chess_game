// Pre-flight check before the first Google Play upload:   npm run check:play
// Fails (exit 1) while a value that only the owner can supply is still a placeholder, or when the public legal pages
// no longer match the in-app texts. Everything it prints as a WARNING is something to double-check by eye.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..', '..');
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const legal = read('constants/legal.json');
const app = read('app.json').expo;
const eas = read('eas.json');

const problems = [];
const warnings = [];

const email = String(legal.meta.supportEmail || '').trim();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || /@example\.(com|org|net)$/i.test(email)) {
  problems.push(`Support email is still a placeholder ("${email}"). Put your public contact address in constants/legal.json -> meta.supportEmail, then run: npm run build:legal`);
}
if (!String(legal.meta.developer || '').trim()) problems.push('Developer name is empty (constants/legal.json -> meta.developer).');
else warnings.push(`The legal texts say the app is made by "${legal.meta.developer}" (constants/legal.json -> meta.developer). The name Google shows on the listing is your Play Console developer name; make sure the two agree.`);

if (Number(legal.meta.minAge) < 13) problems.push('Minimum age is below 13. Chessverse has chat and live video, so keep it at 13 or higher (constants/legal.json -> meta.minAge).');

const pkg = app.android && app.android.package;
if (!pkg || !/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(pkg)) problems.push('app.json -> expo.android.package is missing or not a valid Android package name (e.g. com.yourname.chessverse).');
else warnings.push(`Android package name is "${pkg}". It becomes permanent the moment you upload the first build to Google Play, so be sure about it.`);

if (!(eas.build && eas.build.production && eas.build.production.android && eas.build.production.android.buildType === 'app-bundle')) {
  problems.push('eas.json -> build.production.android.buildType must be "app-bundle" (Google Play only accepts app bundles).');
}
if (!(eas.build && eas.build.production && eas.build.production.autoIncrement)) {
  problems.push('eas.json -> build.production.autoIncrement should be true so every upload gets a higher version code.');
}

// Camera / microphone: the permission list Google Play will see. app.config.js removes what the video library and Expo add.
{
  const camPlugin = (app.plugins || []).find((p) => Array.isArray(p) && p[0] === 'expo-camera');
  const camOpts = (camPlugin && camPlugin[1]) || {};
  if (String(camOpts.cameraPermission || '').length < 30 || String(camOpts.microphonePermission || '').length < 30) {
    problems.push('app.json -> expo-camera plugin needs a clear cameraPermission and microphonePermission text (shown by the system, and by iOS).');
  }
  const prevProfile = process.env.EAS_BUILD_PROFILE;
  process.env.EAS_BUILD_PROFILE = 'production';
  let cfg = null;
  try {
    cfg = require(path.join(root, 'app.config.js'))({ config: JSON.parse(JSON.stringify(app)) });
  } catch (e) {
    problems.push(`app.config.js could not be read: ${e.message}`);
  }
  if (prevProfile === undefined) delete process.env.EAS_BUILD_PROFILE;
  else process.env.EAS_BUILD_PROFILE = prevProfile;
  if (cfg) {
    const blocked = (cfg.android && cfg.android.blockedPermissions) || [];
    const need = ['android.permission.SYSTEM_ALERT_WINDOW', 'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE'];
    let livekit = false;
    try { require.resolve('@livekit/react-native-webrtc', { paths: [root] }); livekit = true; } catch (e) { /* not installed yet */ }
    if (livekit) need.push('android.permission.FOREGROUND_SERVICE', 'android.permission.BLUETOOTH', 'android.permission.BLUETOOTH_ADMIN');
    const missing = need.filter((n) => !blocked.includes(n));
    if (missing.length) problems.push(`app.config.js should block these Android permissions for the store build: ${missing.join(', ')}.`);
    if (!(cfg.plugins || []).some((p) => String(Array.isArray(p) ? p[0] : p).includes('withOptionalHardware'))) {
      problems.push('app.config.js does not register plugins/withOptionalHardware (camera and microphone must be optional features for Play).');
    }
    if (blocked.includes('android.permission.RECORD_AUDIO')) warnings.push('EXPO_PUBLIC_MEDIA_ENABLED=false: this build has no live voice / video and does not ask for the microphone. Remove the video and voice lines from the store listing and Data safety form.');
    if (!livekit) warnings.push('@livekit/react-native-webrtc is not installed here (run npm install). The permission check above is incomplete without it.');
  }
}

const titles = (legal.docs.deletion.sections || []).map((s) => s.title);
for (const need of ['What is deleted', 'What stays']) {
  if (!titles.includes(need)) problems.push(`legal.json deletion doc has no "${need}" section (the Delete account screen shows it).`);
}
for (const id of ['privacy', 'terms', 'rules', 'deletion', 'credits']) {
  if (!legal.docs[id] || !legal.docs[id].sections || !legal.docs[id].sections.length) problems.push(`legal.json is missing the "${id}" text.`);
}

const gen = spawnSync(process.execPath, [path.join(root, 'tools', 'legal', 'generate.js'), '--check'], { encoding: 'utf8' });
if (gen.status !== 0) problems.push(`The public legal pages in public/ are out of date. ${String(gen.stderr || '').trim().split('\n')[0] || 'Run: npm run build:legal'}`);

if (!fs.existsSync(path.join(root, 'supabase', 'schema_account_v9.sql'))) problems.push('supabase/schema_account_v9.sql (account deletion) is missing.');
warnings.push('Run supabase/schema_account_v9.sql in your Supabase SQL editor, or "Delete account" will say it is not set up.');
warnings.push('Set EXPO_PUBLIC_SUPABASE_URL and the Supabase key (EXPO_PUBLIC_SUPABASE_ANON_KEY, or EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY if that is the name in your .env.local) as EAS environment variables for the production build (eas env:set, see PLAY_STORE.md step 5), otherwise the store build cannot sign in.');

for (const w of warnings) console.log(`WARNING  ${w}`);
for (const p of problems) console.log(`PROBLEM  ${p}`);
console.log(problems.length ? `\nNOT READY: ${problems.length} problem(s) above.` : '\nREADY: nothing blocking. Read the warnings once.');
process.exit(problems.length ? 1 : 0);
