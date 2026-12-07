# tools/forge: where the puzzles and checks come from

Everything here runs in plain Node (no phone, no browser) and uses the app's own `lib/` code, so what is verified here is exactly what ships.
Run all commands from `tools/forge/` after `bash build.sh` (it compiles the logic in `lib/` into `tools/forge/lib/`).

| Script | What it does |
|---|---|
| `build.sh` | compile `lib/*.ts` (engine, coach, book, repertoire, trainer, puzzles) to CommonJS |
| `check_rep.js` | every opening line in `lib/repertoire.ts` is legal and every note matches a move |
| `trainer_test.js` | plays the opening trainer logic through all courses |
| `coach_test.js` | sanity checks of Zeno's move feedback |
| `mine.js <seed> <minutes> <out>` | engine-vs-engine games; records positions with a clear tactical or mating chance (`data/cand_*.jsonl`) |
| `select.js` | candidates → verified mate-in-1/2/3 and tactics puzzles (`> data/selected.json`; `TACTICS_ONLY=1 ... > data/tactics_sel.json`) |
| `extras.js` | hand-picked classics (Fool's, Scholar's, smothered ...) and endgame drills (`> data/extras.json`) |
| `gen_stale.js` | `MODE=avoid SEED=9 node gen_stale.js 90 > data/avoid_a.json`: positions where a tempting move stalemates |
| `gen_save.js` | `node gen_save.js 300 > data/save_a.json`: stalemate escapes built backwards and checked exhaustively |
| `assemble.js` | merges everything into `lib/puzzleData.ts`: `node assemble.js > ../../lib/puzzleData.ts` |
| `verify.js` | replays EVERY puzzle through the app's judging code (`lib/puzzles.ts`) and reports problems |

Typical refresh: `bash build.sh && node assemble.js > ../../lib/puzzleData.ts && bash build.sh && node verify.js`.
`verify.js` must print `0 problems` before puzzle data is committed.
