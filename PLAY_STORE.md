# Chessverse on Google Play: checklist

Last updated 6 Dec 2026. Policy facts below were checked against Google's current Play Console Help pages on that date. This is a working checklist, not legal advice: read the Privacy Policy and Terms texts once yourself (`constants/legal.json`) before you publish.

Run `npm run check:play` any time. It tells you what is still a placeholder.

## 1. Three values only you can set

| What | Where | Now |
| --- | --- | --- |
| Public support email (shown in the policies, About screen and Play listing) | `constants/legal.json` → `meta.supportEmail`, then `npm run build:legal` | `support@chessverse.app`. Make sure this mailbox really receives mail: users, reviewers and Google will write to it |
| Developer name (must match your Play developer account) | `constants/legal.json` → `meta.developer`, then `npm run build:legal` | `the Chessverse team` (the texts say "made by the Chessverse team"). The name on your Play listing comes from Play Console → Settings → Developer account |
| Android package name | `app.json` → `expo.android.package` | `com.usmanbuilds.chessverse`. **Permanent once the first build is uploaded to Play.** Letters, numbers, dots and underscores only (no hyphens) |

Use a mailbox you are happy to publish. It appears on public pages.

## 2. What the app now has (all built and tested)

| Google Play rule | Where it is in the app |
| --- | --- |
| Privacy policy reachable in the app and on a public URL | Account/Profile → About & legal → Privacy Policy; sign-in and sign-up screens; web page `/privacy.html` |
| Terms accepted before an account exists (user-generated content policy) | Sign-up has a required tick box: "I am at least 13 years old and I accept the Terms of Use, Community Rules and Privacy Policy" (links open on top, typed text is kept). The version and time are saved with the account |
| Rules that prohibit objectionable content, including child sexual abuse and exploitation | Community Rules + Terms (also `/community-rules.html`, `/terms.html`) |
| In-app report | Chat menu → Report; video & voice menu → Report (sends reason + their last messages to the `reports` table) |
| In-app block | Chat menu → "Block {name}'s messages"; video & voice menu → "Block {name}'s video & voice". Stored on the device, applied again in later games |
| Account deletion inside the app | Profile → About & legal → Delete account (also Edit profile → Delete account). Type your username to confirm |
| Account deletion link on the web | `/delete-account.html` (email request, answered within 30 days) |
| Camera / microphone explained and only on request | Why-screen before the system prompt (already built); plugins strip unused permissions |
| Open-source / artwork credits | About & legal → Credits (Cburnett pieces, CC BY-SA 3.0) |
| Offensive usernames | Sign-up and rename refuse them (same word list as chat) |
| Target API level | React Native 0.88 builds for API 36, which Play requires since 31 Aug 2026 |

Not in the app on purpose: ads, analytics, tracking libraries, payments, location.

## 3. Supabase steps (once)

1. SQL editor → run `supabase/schema_account_v9.sql`. Without it "Delete account" says it is not set up.
2. **Custom email (SMTP).** Supabase's built-in sender only delivers to members of your own Supabase team and is capped at a few emails per hour. Real players would never get password-reset or confirmation emails. Authentication → Emails → SMTP Settings → enable custom SMTP (Brevo, Resend, Mailtrap … any provider).
3. Authentication → URL Configuration → Site URL and Redirect URLs = your website address (see step 4).
4. Decide on email confirmation (Authentication → Sign In / Providers → Email → "Confirm email"). Keep it **off** if you want reviewers to create an account in one step.
5. Reports land in the table `reports` (Table editor). Open it now and then. Google expects you to act on reports.
6. Email deletion requests: run `delete from auth.users where lower(email) = lower('their@email');` in the SQL editor, then email them. (Same text is in `schema_account_v9.sql`.)

## 4. Put the web build online (this gives you the policy URLs)

Follow `WEB_DEPLOY.md`. `npm run build:web` now also writes these pages into `dist/`:

- `https://YOUR-SITE/privacy.html` → Play Console "Privacy policy"
- `https://YOUR-SITE/delete-account.html` → Data safety "Delete account URL"
- `https://YOUR-SITE/terms.html`, `/community-rules.html`, `/credits.html`

Open each one in a browser and check it loads without logging in.

## 5. Build and upload

1. Give the store build its Supabase keys. EAS cloud builds do not see your `.env.local`. Run, with your own values (the anon key is public by design):
   ```
   npx eas-cli env:set --name EXPO_PUBLIC_SUPABASE_URL --value https://YOURPROJECT.supabase.co --environment production --environment preview --visibility plaintext
   npx eas-cli env:set --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value YOUR_ANON_KEY --environment production --environment preview --visibility plaintext
   ```
   (`eas.json` already points each build profile at the environment of the same name. If your `.env.local` calls the key `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, use that name instead; the app reads either.)
2. Test build on your phone first: `npx eas-cli build -p android --profile preview` (gives an APK link).
3. Store build: `npx eas-cli build -p android --profile production` (makes the `.aab`; EAS creates and keeps the signing key; version code goes up automatically).
4. Upload: `npx eas-cli submit -p android` (needs a Google service-account key, see Expo's "Submit to Google Play" page) **or** drag the `.aab` into Play Console → Testing → Internal testing → Create release. If `eas submit` refuses the very first upload, do it by hand once.
5. In Play Console open the release → App bundle explorer / Release dashboard and check **16 KB page size** and the merged **permissions**. Expected: INTERNET, ACCESS_NETWORK_STATE, CAMERA, RECORD_AUDIO, MODIFY_AUDIO_SETTINGS, VIBRATE, WAKE_LOCK. Nothing about location, contacts, storage, SMS or overlays. The live-video library has native code, so the 16 KB check matters; if Play flags it, update `@livekit/react-native-webrtc` and rebuild. Camera and microphone are declared as optional hardware, so the app also installs on devices without them (check Device catalog → no devices lost for "camera").

## 6. Google Play Console, section by section

**Account**
- Personal developer accounts created after 13 Nov 2023 must run a **closed test with at least 12 testers opted in for 14 days in a row** before they can apply for production. Organisation accounts are exempt. Start this as soon as the first build is uploaded; the clock only runs while 12 people stay opted in.
- Finish identity verification in the Console.

**Create app**: name "Chessverse", default language English, type Game, Free, accept declarations.

**Store listing**
- Short description (max 80): `Play chess with friends, take on Zeno, learn openings and solve puzzles.` (72 characters)
- Full description (max 4,000), a version that only claims what is built:
  ```
  Chessverse is a game of tricks and tactics. Play friends online, find a quick match, take on the computer and learn as you go.

  PLAY
  • Quick Match against players around the world, with clocks, increments and delay time controls
  • Challenge a friend with a link or a QR code
  • Play Zeno, the built-in opponent, at four levels, even offline
  • Resign, offer draws, and pick a game up again after a phone call

  LEARN
  • An openings library and trainer with courses
  • Puzzles: mate in 1, 2 and 3, tactics, stalemate and endgames
  • Zeno's coach explains your moves and gives hints
  • Replay and review your games

  SOCIAL, YOUR WAY
  • Quick reactions and phrases; typed chat only if both players switch it on
  • Optional live video and voice in online games, only when you turn it on
  • Report and block players; Community Rules keep games friendly
  • Share highlight cards of your best moments

  MADE FOR YOU
  • Light and dark themes and several board styles
  • No ads
  • Delete your account inside the app whenever you like
  ```
- Graphics: app icon 512×512 PNG with alpha (≤1 MB); feature graphic 1024×500 JPG/PNG without alpha; 2 to 8 phone screenshots, 9:16, each side 320–3840 px (Google recommends at least 4 at 1080 px wide). Ready-made first versions are in the `store-listing/` folder (`icon-512.png`, `feature-graphic-1024x500.png`, six 1080×2100 screenshots taken from the web build of the real app). Replace the screenshots with ones from a real phone if you prefer; Google accepts either.
- Category: Games → Board. Contact email = your public support email. Privacy policy URL = `/privacy.html`.

**App content**
- Privacy policy: the URL above.
- Ads: **No**.
- App access: part of the app needs sign-in. Add instructions: "Playing Zeno, Learn and Puzzles need no account (Account tab → keep going as guest). Online play needs an account: Account tab → Sign in or create an account, create one with any email and a password, tick the consent box. Online games need an opponent, so a demo video is linked here: <link>." Add one or two test accounts (email + password). Record a 1-minute unlisted video of an online game for the reviewers.
- Content rating questionnaire (IARC): violence none; sexual content none; language none in the app itself; gambling none; controlled substances none. Answer **Yes** to "users can interact or exchange content" (chat, video, voice) and **No** to sharing location and to digital purchases. Do not leave it blank: unrated apps can be removed.
- Target audience: **13 and over** (13–15, 16–17, 18+). Not for children, so the Families policy does not apply. The sign-up age tick box matches this.
- News / government / financial / health apps: No. Advertising ID: **No**.
- Data safety: see section 7. Account deletion: Yes, in app and web link `/delete-account.html`.

## 6b. Camera and microphone: what Google checks and what the app does

Google's User Data policy asks for five things. All are built; check them on a phone before you submit.

1. **Asked at the moment of use, never at install or start.** Nothing is requested when the app opens, a game starts or an account is made. Camera: only after you tap the camera button in a game, or the QR button next to the invite-code box in Play with Friends. Microphone: only after you tap the microphone button.
2. **A disclosure screen immediately before Android's own dialog**, saying what is used, why, who receives it and that it is not kept, with two clear choices. Text in a game: "Chessverse will use your camera to send live video to {name} during this game. The video travels through LiveKit, our video service, and only while your camera is on. Chessverse does not record or store it. You can turn the camera off at any time." Buttons: **Agree and continue** / **Not now**. Same for the microphone. Scanning an invite: "Chessverse will use your camera to scan a friend's invite QR code. The picture is read on your phone only. It is not saved, recorded or sent anywhere." Tapping away or pressing Back counts as "Not now", never as consent.
3. **A "no" is respected.** Camera and microphone are separate, so voice-only works. After "Not now" or Android's "Don't allow" the game carries on, nothing is asked again in that game, and after a permanent refusal the app shows "Open Settings" instead of a dialog that can no longer appear (video window and QR scanner both).
4. **A short permission list.** Checked from a real `expo prebuild` plus every native library's own manifest on 6 Dec 2026. Final list: CAMERA, RECORD_AUDIO, INTERNET, ACCESS_NETWORK_STATE, MODIFY_AUDIO_SETTINGS, VIBRATE, WAKE_LOCK. Removed on purpose: foreground service and its screen-sharing service (this avoids Play's foreground-service declaration form), Bluetooth, overlay (SYSTEM_ALERT_WINDOW), storage read and write. Camera and microphone are marked optional hardware.
5. **Policy and forms match.** Privacy Policy section "Camera and microphone", Terms and Community Rules cover live video, Data safety lists Video and Audio as processed ephemerally and not shared (section 7), and the app has Report and Block in the video menu.

Things to do in Play Console and on the phone:

- **Fresh install test:** open the app, make a game: no permission dialog appears by itself. Tap the camera button, then the camera in the window: disclosure first, then Android's dialog. Choose Don't allow: game continues. Try again, Don't allow once more: "Open Settings" appears. Same for the microphone and for the QR button.
- **Demo video for App access** (one minute, unlisted YouTube link): show sign-in, a game, the disclosure screen, tapping Agree and continue, Android's dialog, the video window, turning the camera off, then the Report/Block menu. Reviewers use this to see the disclosure.
- **Declarations form:** camera and microphone are normal runtime permissions and need no special form. If Play Console asks about foreground service types or Bluetooth, the answer is none (they are removed).
- **Live video with strangers is what a reviewer will think hardest about.** Quick Match pairs strangers. The safeguards they look for are all there (opt-in, receiving needs a tap on Watch, Report, Block, Community Rules, age 13+). Keep your reports table checked.
- **Safest first release (optional):** if you want the lowest-risk first review, ship version 1 without live voice and video and add it in an update. Set `EXPO_PUBLIC_MEDIA_ENABLED=false` for the production environment (`npx eas-cli env:set --name EXPO_PUBLIC_MEDIA_ENABLED --value false --environment production --visibility plaintext`), build, and the app has no video or voice buttons and no microphone permission; only the camera permission (QR scan) remains. In that case remove the video/voice lines from the listing text, Data safety (Video, Audio) and the policy text (`constants/legal.json`, then `npm run build:legal`). Delete the variable and rebuild to bring video back.

## 7. Data safety answers

| Data | Collected | Shared | Optional | Why |
| --- | --- | --- | --- | --- |
| Email address (Personal info) | Yes | No | Required | Account management |
| User IDs: username, account ID (Personal info) | Yes | No | Required | App functionality, account management |
| Country you choose, avatar colour (Other info) | Yes | No | Optional | App functionality, personalisation |
| Other actions: games, moves, results (App activity) | Yes | No | Required for online play | App functionality |
| Other in-app messages: chat and reports (Messages) | Yes | No | Optional | App functionality, fraud prevention, security and compliance |
| Video (Photos and videos) | Yes, processed ephemerally | No | Optional | App functionality |
| Voice or sound recordings (Audio) | Yes, processed ephemerally | No | Optional | App functionality |

- "Shared" is No because Supabase and LiveKit act as service providers on your behalf.
- Everything else (location, financial, health, contacts, device IDs, crash logs, web browsing): **not collected**.
- Security practices: data is encrypted in transit **Yes**; users can request deletion **Yes** (in app + URL); independent security review: No.
- Video and voice are not stored by you. Google may let you leave ephemeral data out of the form, but declaring it is safer because the camera and microphone permissions are visible to reviewers.

## 8. Things I could not check from here (please do)

- **A real Android phone.** Everything was tested in a browser and with type-checking. Check on a phone: sign-up tick box, About & legal, Delete account, the Android Back button closing the policy screen first, camera/microphone prompts, and that the bottom of screens is not hidden by the navigation bar (Android 15+ draws edge-to-edge).
- **16 KB page size** of the video library (see step 5.5).
- **The name "Chessverse".** Search Google Play, the web and your country's trademark register for a clash before you commit to it. Also the app icon and "Zeno" if you plan to market them.
- **Reports need a reader.** Reports are read by you. If nobody reads them, the Terms promise more than you do. Check `reports` weekly once players arrive.
- **Blocks live on the player's device.** A blocked player is hidden in chat and video in later games, but can still be matched with you. That satisfies Google's rule; a server-side block list would be a feature for later.
- **Deleting an account also deletes its games from the opponent's history** (the database cascades). The policies say so. Keeping opponents' history would need a database change later.
- **Username filter** is a courtesy check (word list, plus separators and digits). Reports are the safety net. Some rare real names containing a swear word are refused.
- **Policy wording** describes what the app does today. Change the text in `constants/legal.json` whenever the app changes (for example if you add analytics, ads or payments), then run `npm run build:legal`.
