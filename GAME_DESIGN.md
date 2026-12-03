# Chain Link — Design Notes

## 2026-09-03: Difficulty bump (grid 4x4 → 5x5, chain 7 → 9-10)

**Report:** user's friends solve it in 4-6 seconds once they've seen the
pattern a couple times.

**Root cause, confirmed in code before touching anything:**
- Every single shipped puzzle (all 212, `src/data/puzzles.json`) has a
  solution path of **exactly 7 cells** on a **fixed 4x4 grid**. No
  variation ever. Once a player's seen a few days, the shape of the
  problem (16 cells, 6 moves, corner-ish start/end) is fully known —
  there's nothing left to figure out except which of ~2-3 neighbors is
  the real link, and with only 16 words on screen at once that's a
  glance, not a puzzle.
- `connections` in each puzzle only encodes the intended solution edges
  (see `validatePath` in `src/hooks/useGameState.js`) — there are no
  decoy/dead-end branches. The drag UI (`src/components/Grid.jsx`)
  doesn't validate per-step either, only on submit. So a sharp player
  is really just doing rapid word-association against a tiny, fully-
  visible board with no wrong turns to filter out.

**Fix (user-selected, from 3 options presented):**
- Grid: 4x4 (16 cells) → **5x5 (25 cells)**.
- Chain length: fixed 7 → **9-10 cells** (randomized per puzzle).
- Flat harder every day (not a weekday ramp like Mirror/Pathways —
  the complaint was "always too easy," not "easy days only").
- Scope: **2026-09-04 through 2026-12-31 regenerated** (119 days).
  2026-09-03 (today) left untouched — friends already played it,
  same rule Mirror's GAME_DESIGN.md lesson establishes: never mutate
  a puzzle someone may have already solved.
- Decoy connections (fake branches that dead-end) were considered but
  not built this round — grid+length alone removes the "glance and
  solve" problem; adding real, verified decoy compound-words on top is
  a bigger content lift. Revisit if 5x5/length-9 still gets solved in
  single-digit seconds.

**Implementation:**
- `src/components/Grid.jsx` / `Grid.module.css`: grid dimensions were
  hardcoded to 4 (both the CSS `repeat(4, 1fr)` and the SVG path math's
  `100/4` cell size). Made dynamic off `puzzle.grid.length` so any
  future size works without another code change.
- `scripts/generate-puzzles.mjs` (new): a curated compound-word graph
  (~150 nodes, real verified English compounds/phrases, same style as
  the original FIRE→PLACE→MAT chain) + random-walk puzzle generator.
  For each date: walks the graph for a 9-10 word unique chain, threads
  a self-avoiding path of that length onto the 5x5 grid, fills the
  remaining 15-16 cells with other graph words (unused ones from the
  same pool, not required to connect to anything — the game only ever
  checks the explicit `connections` list, never a live dictionary, so
  filler words can't accidentally create a false-valid move; they're
  just visual noise). Verifies every generated puzzle before writing:
  adjacency holds along the whole solution, no duplicate words on one
  grid, `connections` has an entry for every solution edge.
- Old 4x4/length-7 puzzles (2026-06-03 through 2026-09-03) are left
  as-is in `puzzles.json` — already played, not touched, per the
  Mirror lesson above.

## 2026-11-24: Word bank rebuild (sequences were repeating)

**Report:** lots of common words day to day. In the pending schedule,
whole sequences repeated (WORK BENCH MARK DOWN on 6 of 37 days).

**Root causes:**
- Only 164 of 555 bank words had links both in and out, so only those
  could sit mid-chain. Earlier batches mostly added dead ends.
- The cooldown tracked words, not links, and filler use blocked
  solution use. The same few corridors came back every 7 days.
- The live site was last deployed 2026-10-21, so the November fixes
  never reached players.

**Fix:** about 1,560 new edges aimed at bridging dead ends. Cooldowns
are now separate for solution words (28 days), solution links (60) and
filler (7), relaxing only when needed. Boards where bank links form a
second START to END route are rejected, since the game accepts only the
listed solution. Removed SHINE SHOE (now SHOE SHINE) and FOREPLAY.

**Scope (final, 2026-12-02):** the bank fix wasn't deployed before
2026-11-25, so Nov 25 to Dec 2 were played on the old build and are
reset to exactly what is live. 2026-12-03 through 2027-03-31 (119 days)
generated with the new bank; the cooldown is seeded from what players
really saw.

**Validation of that run:** every board is 5x5 with 25 unique words, a
9-10 word chain of adjacent cells, every link in the bank, and exactly
one START to END route. Played days unchanged. 546 different solution
words; no solution word repeats within 20 days, no link within 51.
Every one of the 772 links used was read by hand; 13 bad bank edges
removed (FAIRY GOD, CHILD PLAY, LOAD STONE, DRIVER SEAT, MIND FIELD,
MOTHER LOAD, BEAM WIDTH, CROSS EYE, FIT NESS, MONEY LAUNDER, FORM FIT,
MOTION SICK, TALK TIME).

## 2026-12-02: Puzzles through 2028-03-31, bank refreshed for variety

**Report:** vocabulary felt stale; asked for different words as much as
possible, puzzles through 2028-03-31.

**Bank:** 1,012 -> 1,482 words (about 1,190 new edges, mostly brand-new
words such as BARN, CHESS, LOBSTER, PUMPKIN, THUNDER), each given links in
and out where a real compound exists. Mid-chain words 551 -> 783.

**Picker:** a word's weight is now idle days divided by (1 + times used)^2,
so rarely used words beat hubs even after both have rested. Cooldowns
raised: solution words 45 days, links 180 days (both still relax on a
hard day rather than fail).

**Result, 2026-12-03 to 2028-03-31 (485 days):** 1,011 different solution
words. No solution word repeats within 7 days; the ones that come back
every 1-2 weeks are connector words (UP, OUT, OFF, DOWN, BACK) that most
English compounds need. No link repeats within 102 days.

**Checks:** every board structurally sound with exactly one START to END
route; played days unchanged; every link used was read by hand. Removed
10 more bad edges found that way (brands NICKEL BACK, SPARK NOTE, FACE
BOOK, HOLIDAY INN, BATTLE STAR; not real alone DECKER BUS, OVER JOY,
COOP DOOR, OWL LIGHT, PAPER WHITE).

**New generator flags:** `--respect-future` (single-date patch keeps its
spacing from later days too), `--salt` (try alternative layouts for a
patch), `--progress` (per-day progress on stderr).
