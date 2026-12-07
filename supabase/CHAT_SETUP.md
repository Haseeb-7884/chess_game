# Reactions & chat — setup (Phase 2, item 7)

Quick reactions, preset phrases and opt-in typed messages between the two players of a game.
Nothing is stored: messages go straight from one phone / browser to the other over a Supabase Realtime "broadcast" channel called `chat:<game id>`.

## One step for you

Run `supabase/schema_social_v7.sql` once in the Supabase SQL editor (after `schema_games_v6.sql`). It is safe to re-run.

It does two things:

1. **Private chat channels** — a policy so that only the two players of a game can join `chat:<game id>`.
2. **Reports** — the `reports` table and the `report_user` function behind the Report button. Nobody can read the table from the app; open **Table editor → reports** in the Supabase dashboard to review them (reason, who, which game, and the last few things the reported player sent).

## If you skip it

The app still works: reactions and quick phrases use a public fallback channel. Typed messages say "not available right now" and the Report button shows "couldn't send the report".

## What the player sees

- **React** button (next to Resign / Draw): a tray over the board with 8 emoji and 10 preset phrases. The emoji floats over the sender's and the opponent's player bar; phrases show as a speech bubble.
- **Chat** button: message history, options (mute, hide swear words, report). Typed messages are **off by default**: a player turns them on, and they only work when **both** players have them on.
- Typed messages are limited to 140 characters, links are replaced with `[link]`, swear words are hidden on the receiving side, and sending is rate limited.
- Camera / microphone stay opt-in and separate (see `MEDIA_SETUP.md`).

## In the browser

Exactly the same feature, no extra setup and no https requirement (it is plain Supabase Realtime, no camera or microphone):

- **Wide desktop window:** the chat opens as a panel in the side column, above the Resign / Draw / React / Chat buttons. The React tray pops up above the buttons.
- **Phone-sized window:** the chat opens as a sheet over the lower part of the game; the tray sits above the buttons.
- The emoji float over the player bars on both screens, phrases show as speech bubbles, Esc closes the tray or the chat.
- Browser and phone players can chat with each other in the same game.

## Tests

```
bash tools/chat/build.sh && node tools/chat/test.js
```
