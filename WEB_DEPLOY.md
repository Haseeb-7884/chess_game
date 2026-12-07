# Putting Chessverse on the web

The browser version is the same app as the phone version, built as a static site (plain files, no server of your own).

## 1. Build it

```
npm run build:web
```

This writes the finished site into `dist/` and then checks that nothing is missing (bundle, install manifest, icons, share picture).

Two things are baked in at build time, so set them where you build (your computer, or the Environment Variables page of Netlify / Vercel / Cloudflare):

| Variable | What it is |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Project URL from Supabase, Settings, API |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | The `anon` public key from the same page (safe to ship; never use the service-role key) |
| `SITE_URL` (optional) | Final address, e.g. `https://play.yourname.com`. Link previews (WhatsApp, LinkedIn, X) need it for the picture. Without it the site still works, the preview just has no picture. |

On Windows cmd: `set SITE_URL=https://play.yourname.com && npm run build:web`.

Without the two Supabase variables the site still opens and Play vs Computer, Learn and Puzzles work, but sign-in shows "Supabase isn't configured".

## 2. Host `dist/`

Any static host works, as long as it is **https** (camera, microphone and "install" need it) and sends unknown addresses to `index.html`. That is already configured:

- **Netlify**: connect the repo (build command `npm run build:web`, publish folder `dist`) or drag the `dist` folder onto netlify.com/drop. Uses `public/_redirects` and `public/_headers`.
- **Vercel**: import the repo; `vercel.json` sets the build and the rules.
- **Cloudflare Pages**: build command `npm run build:web`, output folder `dist`.

Host it at the root of a domain or sub-domain (`https://play.yourname.com/`), not under a folder such as `/chess/`.

## Legal pages (needed for Google Play)

`npm run build:web` also writes `privacy.html`, `terms.html`, `community-rules.html`, `delete-account.html` and `credits.html` into `dist/` from the same text the app shows (`constants/legal.json`). After hosting, they live at `https://YOUR-SITE/privacy.html` and so on. Use those addresses in Play Console. To change the wording or your support email, edit `constants/legal.json`, run `npm run build:legal`, and rebuild. See `PLAY_STORE.md`.

## 3. Tell Supabase the address

Supabase dashboard, Authentication, URL Configuration:

- **Site URL**: your address, e.g. `https://play.yourname.com`
- **Redirect URLs**: add `https://play.yourname.com/**` (password-reset and confirmation e-mails, invite links)

## 4. Database and functions (once)

Run these in the Supabase SQL editor, **in this order** (skip any you already ran): `schema.sql`, `schema_games.sql`, `schema_games_v2.sql`, `schema_games_v4.sql` (it already contains v3), `schema_profiles_v2.sql`, `schema_signup_fix.sql` (fixes the "Database error saving new user" sign-up error), `schema_games_v5.sql`, `schema_games_v6.sql`. The newer files (v4, profiles_v2, signup_fix, v5, v6) are safe to run again.

Deploy the move checker: `npx supabase functions deploy make-move` (then run STEP 4 inside `schema_games_v5.sql`).

Live video and voice (optional): follow `supabase/MEDIA_SETUP.md` (LiveKit keys for the `media-token` function). The game works without it.

## 5. Check it works (5 minutes)

1. Open the address in Chrome on a computer and on a phone; the sign-in page loads with no red errors.
2. Create two accounts (two browsers or a normal and a private window), play a Quick Match, make a few moves each way; clocks tick for the player to move only.
3. Challenge a friend by link: open the link in the second browser; it lands on the invite.
4. Send a link in WhatsApp: the preview shows the Chessverse picture and title.
5. Phone: Safari Share, Add to Home Screen (or Chrome, Install app): opens full screen with the knight icon.

## Updating the site

Run `npm run build:web` again and upload `dist/` (or push to the repo if the host builds for you). Visitors get the new version on their next reload.
