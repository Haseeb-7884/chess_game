# Live camera & voice bubble: setup guide

The video and voice travel **phone to phone through LiveKit** (WebRTC). Supabase is only asked one small
question per game: "is this person a player of this live game?" It answers with a short-lived pass.
Nothing about the video or voice is stored in Supabase, and moves and clocks (`make-move`) are untouched.

Until you finish the steps below the feature is simply invisible in the app. Nothing else changes.

It works on the **phone app** (Android / iOS dev or store build) and in the **browser version** (the same web build you
host). Steps 1 and 2 are shared; step 3 is only for the phone app.

## 1. Create the LiveKit project (about 5 minutes)

1. Sign up at https://cloud.livekit.io and create a project (any region close to most of your players).
2. In the project settings copy three values: the **WebSocket URL** (`wss://<name>.livekit.cloud`),
   an **API key**, and the **API secret** (create a key under Settings > Keys).
3. Check the plan limits and pricing on LiveKit's pricing page before launch. Cost scales with participant
   minutes and bandwidth. The app keeps this low on purpose: audio-only by default, video only when a player
   turns the camera on, and only the opponent who taps Watch receives it.

You can also self-host LiveKit later. Nothing in the app changes except the three secrets below.

## 2. Give the secrets to Supabase and deploy the token function

Run these in the project folder (needs the Supabase CLI and `supabase login` / `supabase link` once):

```bash
supabase secrets set LIVEKIT_URL=wss://<your-project>.livekit.cloud LIVEKIT_API_KEY=<key> LIVEKIT_API_SECRET=<secret>
supabase functions deploy media-token
```

The API secret stays on the server. It is never put in the app.

Server-side off switch: `supabase secrets unset LIVEKIT_API_SECRET`. The function then answers 501 and the app
quietly hides the feature without retrying.

## 3. Build the app (WebRTC cannot run in Expo Go)

On your PC, in the project folder:

```bash
npm install                      # installs the new LiveKit packages and updates package-lock.json
npm i -g eas-cli                 # once
eas login
eas init                         # once, if the project is not linked to EAS yet
```

The gitignored `.env` file is **not** uploaded to EAS, so give EAS the two public values once:

```bash
eas env:create --name EXPO_PUBLIC_SUPABASE_URL --value https://<your-project>.supabase.co --environment development --environment preview --environment production --visibility plaintext
eas env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon key> --environment development --environment preview --environment production --visibility plaintext
```

(If your eas-cli version rejects repeated `--environment`, run `eas env:create` with no flags and answer the prompts.)

Then build a test app and install it on two Android phones:

```bash
eas build --profile development --platform android
npx expo start --dev-client
```

`development` makes an APK with the dev tools, `preview` makes a plain installable APK, `production` makes the
Play Store bundle (`.aab`). The production profile also removes a few permissions a chess app never needs, so
Play does not ask you to justify them.

Local kill switch (needs a rebuild): `EXPO_PUBLIC_MEDIA_ENABLED=false`.

## 3b. Browser (web) version

Nothing extra to build: the web export already contains it. How it behaves:

- The feature appears only when the page is **secure (https, or localhost)** and the browser has WebRTC. On plain
  `http://` addresses (for example `http://192.168.x.x:8081` during LAN testing) browsers refuse camera and microphone
  access, so the buttons simply do not show. Your hosted site must be served over https.
- The video library is a separate download (about 600 KB, loaded only when a live game connects), so the lobby and
  every other page load exactly as before.
- Permissions follow the same rule as on the phone: nothing is asked until the player taps the camera or microphone
  button and agrees on the app's own explanation. If the browser has blocked the site, the dialog tells the player to
  click the lock icon in the address bar.
- Sound only plays after the player taps Watch (browsers require a tap before playing sound).
- The same small **floating window** is used in the browser as on the phone: it opens on top of the game when you click
  the camera button in the game header, and you can **drag it anywhere** with the mouse (or a finger on a tablet),
  **minimize** it to a round bubble, and it remembers where you left it on that device. It never moves or resizes the
  board. On a wide desktop window it starts in the free space to the right of the side panel.
- Leaving the game, or closing the tab, releases the camera, microphone and the connection.

## 4. Test with two phones (or two browsers)

1. Sign in with two different accounts and start a game (Quick Match or a challenge).
2. After about a second a small camera button appears in the game header. Tap it to open the floating window.
3. Tap the camera or the microphone. You see the app's own explanation first, then Android's permission dialog.
   "Not now" or "Don't allow" means the app does not ask again in that game.
4. On the other phone, tap **Watch** to see and hear the opponent. Nothing is received until Watch is tapped.
5. Try the weak-network behaviour: turn on Airplane mode for a few seconds, or use a slow connection. The panel says
   "Reconnecting...", video steps down, then audio-only, and recovers by itself. The board and clocks never stop.
6. Press Home during a game: the camera stops at once. Come back and it resumes. Leaving the game releases the
   camera, microphone and the room.
7. In the LiveKit dashboard you should see a room named `chessverse-game-<game id>` with at most two people.

## 5. Google Play checklist

- **Data safety form:** the app now transmits live audio and video off the device (to your LiveKit service), only
  while a player has turned the camera or microphone on. It is not stored or recorded by the app. A cautious way to
  declare it: Photos and videos (Videos) and Audio (Voice or sound recordings), purpose "App functionality",
  optional, encrypted in transit, not used for ads. Google's wording on "ephemeral" real-time data can change, so read
  the current Data safety help text when you fill this in.
- **Privacy policy:** add a short paragraph: camera and microphone are used only if the player turns them on in a
  live game, the stream goes only to the opponent through a media provider, and it is not recorded or stored.
- **Permission prompts:** already handled in the app. Nothing is requested at install, app start or game start.
  The system dialog appears only after the player taps the camera or microphone and agrees on the app's own
  explanation screen. Voice-only works without the camera. If a permission is blocked the app offers to open
  Settings.
- **Content rating questionnaire:** answer that users can communicate with each other (live audio and video).
- **User-generated content policy:** the app has mute, block, a one-tap off switch and a **Report** option (voice & video
  menu and the chat menu; run `supabase/schema_social_v7.sql` for it). Reports land in the `reports` table in the
  Supabase dashboard. Google also expects a support e-mail address and a privacy policy link on the store listing,
  which are yours to add.
- **Permissions declaration:** the production build does not request foreground-service, Bluetooth, overlay or
  storage permissions, so no extra Play declaration forms should be needed for them.

## 6. If something does not work

| Symptom | Likely cause |
| --- | --- |
| No camera button in the game | Running in Expo Go, a web page that is not https, or `media-token` not deployed or secrets not set. |
| Button shows but "Voice & video unavailable" | The function returned 501 (secrets missing) or 404 (not deployed). |
| Connects, but no video from the other player | They have not turned the camera on, or you have not tapped Watch. |
| "Voice & video paused. Tap to try again." | The connection failed 8 times in a row. Check the phone's network, then tap the note. |
| Works on Wi-Fi, fails on mobile data | Rare on LiveKit Cloud. Check any VPN or restrictive network on the phone. |

Server logs: `supabase functions logs media-token`.
