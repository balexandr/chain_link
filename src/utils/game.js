// Pure game logic, kept free of React and storage so it can be unit tested.

// Day 1 of the puzzle numbering shown in the header and share text.
const EPOCH = '2026-06-09';
const DAY_MS = 86400000;

// Puzzles roll over at midnight ET for every player.
export function getTodayKey(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);
}

// "YYYY-MM-DD" n days after dateKey (calendar math, no time zone involved).
export function addDays(dateKey, n) {
  return new Date(Date.parse(`${dateKey}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

// Minutes New York is ahead of UTC at this instant (-300 EST, -240 EDT).
function etOffsetMinutes(ms) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York', hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    }).formatToParts(new Date(ms)).map((p) => [p.type, Number(p.value)]),
  );
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
}

// Time left until the next puzzle, which unlocks at midnight ET wherever
// the player is. DST changes happen at 2am, so midnight always exists.
export function msUntilNextEtMidnight(now = new Date()) {
  const [y, m, d] = addDays(getTodayKey(now), 1).split('-').map(Number);
  const midnightAsUtc = Date.UTC(y, m - 1, d);
  let target = midnightAsUtc - etOffsetMinutes(midnightAsUtc) * 60000;
  target = midnightAsUtc - etOffsetMinutes(target) * 60000;
  return target - now.getTime();
}

export function getPuzzleNumber(dateKey) {
  return Math.floor((new Date(dateKey) - new Date(EPOCH)) / DAY_MS) + 1;
}

const isCount = (n) => Number.isInteger(n) && n >= 0;

function isCellList(path, size) {
  return Array.isArray(path) && path.every((cell) =>
    Array.isArray(cell) && cell.length === 2 && cell.every((v) => Number.isInteger(v) && v >= 0 && v < size));
}

// Saved progress only counts for the day it was saved, and only if it has
// the expected shape; anything else means a fresh game. winRecorded is
// missing from saves made before it existed: a won save then counts as
// already recorded so its side effects don't fire again.
export function parseSavedState(raw, dateKey, gridSize = Infinity) {
  if (!raw) return null;
  let saved;
  try { saved = JSON.parse(raw); } catch { return null; }
  if (!saved || typeof saved !== 'object' || saved.dateKey !== dateKey) return null;
  const { attempts, gameStatus, elapsedSeconds, winPath = null } = saved;
  if (!isCount(attempts) || !isCount(elapsedSeconds)) return null;
  if (gameStatus !== 'playing' && gameStatus !== 'won') return null;
  if (winPath !== null && !isCellList(winPath, gridSize)) return null;
  if (gameStatus === 'won' && (!winPath || winPath.length < 2)) return null;
  const winRecorded = typeof saved.winRecorded === 'boolean' ? saved.winRecorded : gameStatus === 'won';
  return { dateKey, attempts, gameStatus, elapsedSeconds, winPath, winRecorded };
}

// 4-directional neighbors only, no diagonals.
export function isAdjacent([r1, c1], [r2, c2]) {
  return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
}

// Every consecutive pair in the path must appear in connections in that
// exact order, so the words the player walks always read as the real
// compound (CAT -> WALK for catwalk, never WALK -> CAT).
export function validatePath(path, grid, connections) {
  for (let i = 0; i < path.length - 1; i++) {
    const wordA = grid[path[i][0]][path[i][1]];
    const wordB = grid[path[i + 1][0]][path[i + 1][1]];
    if (!connections.some(([a, b]) => a === wordA && b === wordB)) return false;
  }
  return true;
}

// The path after dragging onto cell [r, c]: back onto the previous cell
// undoes the last step, an unvisited neighbor extends it, anything else
// leaves it unchanged (same array).
export function extendPath(path, [r, c]) {
  if (path.length === 0) return path;
  const last = path[path.length - 1];
  if (last[0] === r && last[1] === c) return path;
  const prev = path[path.length - 2];
  if (prev && prev[0] === r && prev[1] === c) return path.slice(0, -1);
  if (!isAdjacent(last, [r, c])) return path;
  if (path.some(([pr, pc]) => pr === r && pc === c)) return path;
  return [...path, [r, c]];
}

export function endsAt(path, [r, c]) {
  const last = path[path.length - 1];
  return !!last && last[0] === r && last[1] === c;
}

// mm:ss, or --:-- when there is no time yet.
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--';
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}

// Short total for a narrow stat tile: "45s", "12m", "3h".
export function formatDuration(seconds) {
  const s = isCount(seconds) ? seconds : 0;
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  return `${Math.floor(s / 3600)}h`;
}

// First try = 100%, then 1/attempts.
export function getAccuracy(attempts) {
  return attempts > 0 ? Math.round((1 / attempts) * 100) : 100;
}

export function buildShareText({ puzzleNumber, elapsedSeconds, attempts }) {
  const tries = `${attempts} ${attempts === 1 ? 'attempt' : 'attempts'}`;
  return `Chain Link #${puzzleNumber} 🔗\n⏱ ${formatTime(elapsedSeconds)}  •  ${tries}  •  🎯 ${getAccuracy(attempts)}%`;
}
