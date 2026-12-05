# Chain Link: Daily Word Path Puzzle

A daily puzzle where you draw a path through a word grid. Every step in the path must form a compound word with the next (FIRE → PLACE → MAT). One solution per day.

Part of [NoodleGames](https://noodlegames.co). Live at https://chainlink.noodlegames.co.

## How to play

A **START** cell (green) and an **END** cell (red) are marked on the grid. Draw a path from START to END where each adjacent pair reads as a compound word, in order (FIRE → PLACE is valid, PLACE → FIRE is not).

- Moves are up, down, left, right. No diagonals, no revisiting a cell.
- Press on START, drag through the grid, release on END to submit. Releasing anywhere else clears the path.
- Unlimited attempts. The timer keeps running and accuracy (1 / attempts) drops with each wrong try.
- A new puzzle every day at midnight ET.

Grids are 5x5 with a 9-10 word chain (4x4, 7 words before 2026-09-09).

## Scoring and sharing

The win screen shows time, attempts and accuracy, and shares them by text message (native share sheet, or clipboard as a fallback). Solve time also goes to the daily top-3 leaderboard (Supabase). After finishing any NoodleGame, the footer shows **Share all completed**, which sends every game solved today in one message.

## Development

```sh
npm install
npm run dev       # local dev server
npm test          # Vitest: logic, hooks, components, CSS, puzzle data
npm run build     # production build to dist/
npm run preview   # serve the build
npm run deploy    # build and publish dist/ to GitHub Pages
```

Leaderboard and profile history need `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` (see `.env.example`). Without them the game still works and those features are skipped.

## Puzzles

`src/data/puzzles.json` holds one puzzle per date (2026-06-03 through 2028-03-31): `grid`, `start`, `end`, `solution` and `connections` (the ordered word pairs the game accepts). The game checks only `connections`, never a dictionary. Adding dates needs no code change.

`scripts/generate-puzzles.mjs` builds puzzles from a curated compound-word graph:

```sh
node scripts/generate-puzzles.mjs --dry-run                          # next 90 new days
node scripts/generate-puzzles.mjs --from=2028-04-01 --to=2028-06-30
```

Flags: `--from`, `--to`, `--dry-run`, `--cooldown=N`, `--respect-future`, `--salt=X`, `--progress`, `--force`. By default `--from` is the day after the last existing puzzle and `--to` is 90 days later, so existing dates are never touched. Writing a date on or before today (ET) is refused unless you pass `--force`; never regenerate a date players may have seen (`scripts/range.mjs`). `npm test` checks every date: well-formed grid, adjacent solution path, and exactly one accepted route. See `GAME_DESIGN.md` for the history behind the generator.

## Project structure

```
src/
  App.jsx                 layout, header, footer, modals
  hooks/useGameState.js   today's puzzle, timer, attempts, saved progress
  hooks/useStats.js       stats persistence
  utils/game.js           pure rules: date key, numbering, path validation, share text
  utils/stats.js          pure streak and stats updates
  utils/leaderboard*.js   leaderboard client and Chain Link's score
  utils/shareAll.js       cross-game "Share all" (shared across the suite)
  lib/                    Supabase client, auth, profile history (shared)
  components/             Grid, WinScreen, StatsScreen, HowToPlay, LeaderboardPanel, icons
  data/puzzles.json       daily puzzles
scripts/generate-puzzles.mjs
```

Stack: React 19, Vite, CSS Modules, localStorage, GitHub Pages.
