// Pure stats logic behind useStats. Every recorded game is a win (there is
// no way to lose), so gamesPlayed and gamesWon move together and win rate
// is not shown.

const DAY_MS = 86400000;

export function getDefaultStats() {
  return {
    gamesPlayed: 0,
    gamesWon: 0,
    currentStreak: 0,
    maxStreak: 0,
    bestTime: null,
    totalTime: 0,
    lastCompletedDate: null,
  };
}

const isCount = (n) => Number.isInteger(n) && n >= 0;
const isDateKey = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);

// Stored JSON over defaults, field by field: older saves missing a field
// still load, and a corrupt field falls back to its default.
export function parseStats(raw) {
  const stats = getDefaultStats();
  let saved;
  try { saved = JSON.parse(raw); } catch { return stats; }
  if (!saved || typeof saved !== 'object') return stats;
  for (const key of ['gamesPlayed', 'gamesWon', 'currentStreak', 'maxStreak', 'totalTime']) {
    if (isCount(saved[key])) stats[key] = saved[key];
  }
  if (isCount(saved.bestTime)) stats.bestTime = saved.bestTime;
  if (isDateKey(saved.lastCompletedDate)) stats.lastCompletedDate = saved.lastCompletedDate;
  return stats;
}

// A streak is broken once a whole day passes without a win. Returns stats
// unchanged when the streak is still alive (last win today or yesterday).
export function expireStreak(stats, todayKey) {
  if (stats.currentStreak === 0) return stats;
  const last = stats.lastCompletedDate;
  if (last === todayKey || isConsecutiveDay(last, todayKey)) return stats;
  return { ...stats, currentStreak: 0 };
}

export function isConsecutiveDay(dateA, dateB) {
  if (!dateA || !dateB) return false;
  const diff = Math.abs(new Date(dateB) - new Date(dateA));
  return diff >= DAY_MS && diff < 2 * DAY_MS;
}

// Returns prev unchanged when this date was already recorded.
export function applyWin(prev, dateKey, elapsedSeconds) {
  if (prev.lastCompletedDate === dateKey) return prev;
  const continues = isConsecutiveDay(prev.lastCompletedDate, dateKey) || prev.gamesPlayed === 0;
  const currentStreak = continues ? prev.currentStreak + 1 : 1;
  return {
    ...prev,
    gamesPlayed: prev.gamesPlayed + 1,
    gamesWon: prev.gamesWon + 1,
    totalTime: prev.totalTime + elapsedSeconds,
    lastCompletedDate: dateKey,
    bestTime: prev.bestTime === null || elapsedSeconds < prev.bestTime ? elapsedSeconds : prev.bestTime,
    currentStreak,
    maxStreak: Math.max(prev.maxStreak, currentStreak),
  };
}
