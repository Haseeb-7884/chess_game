# Shareable highlights — setup (Phase 3, item 8)

After a game (result screen) or in the replay screen, **Share highlight** opens a sheet with a branded picture card of the best moment: checkmate, a sacrifice that led to mate, winning a queen or rook, a promotion, a big evaluation swing, or just the final position. Players share it to WhatsApp status, Instagram, TikTok, X, or anywhere else.

It is a **picture card (PNG), not a video clip.** Two sizes: Post 4:5 (1080×1350) and Story 9:16 (1080×1920).

## Steps for you

1. **Install the two new packages** (they come with the updated `package.json`):

   ```
   npm install
   ```

   `expo-sharing` and `react-native-view-shot` contain native code, so **make a new development / EAS build** for the phone app (the website needs nothing). An older build keeps working: it just shares the caption + link instead of the picture.

2. **Run `supabase/schema_social_v8.sql`** once in the Supabase SQL editor (after `schema_social_v7.sql`). Safe to re-run. It adds the share counter (see below). Skipping it only means shares are not counted; sharing itself still works.

3. **Phone app only (optional):** set `EXPO_PUBLIC_SITE_URL=https://your-site` in `.env.local` (same address as `SITE_URL` in `WEB_DEPLOY.md`). Without it, shares from the phone app carry the picture and text but no link. The website always uses its own address.

## What the player sees

- The best card is selected first; your own highlights rank above what your opponent did to you (those stay available as cards). The engine adds "Big swing / Turning point / Mate is coming" cards after a few seconds of background analysis ("Looking for more highlights…").
- **Share image**: phone app and phone browsers open the system share sheet with the picture (pick WhatsApp status, Instagram, TikTok, X, Messages, Save to Photos…). Desktop browsers without file sharing save the PNG and copy the caption.
- **WhatsApp** and **X** buttons open those apps with the caption and link (text only — their web addresses cannot attach a picture; use Share image for the picture). **Copy caption** and **Save image** are on the website.
- Every link carries `?utm_source=share&utm_medium=<where>&utm_campaign=highlight`, so visits from shared cards show up in your web analytics.

## Counting shares (growth metric)

Each share that was handed to the browser / phone, opened in WhatsApp / X, copied, or saved is recorded as one row: who, where to (`system`, `whatsapp`, `x`, `copy`, `download`), the kind of moment and the card size. No pictures, names or moves are stored. A cancelled share sheet is not counted. "System" means the share sheet was opened and completed on the web; on the phone apps the OS does not say whether the person finished, so it counts opened sheets.

Nobody can read the tables from the app. To see the numbers, in the Supabase SQL editor:

```sql
select * from public.share_stats limit 50;                    -- per day, target and moment: shares and people
select count(*) from public.share_events;                     -- all shares so far
```

A player is limited to 30 counted shares per hour.

## Notes

- The moment finder, card drawing and caption/link logic are plain TypeScript with unit tests: `bash tools/highlights/build.sh && node tools/highlights/test.js`.
- The piece drawings on the card are generated from `components/PieceGlyph.tsx`. If you ever change the pieces, run `python3 tools/highlights/gen_pieces.py`.
- Phone pictures are taken from the on-screen card, so their size depends on the phone's screen (roughly 900–1100 px wide). The website produces exact 1080 px pictures.
