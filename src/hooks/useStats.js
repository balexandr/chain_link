import { useState, useCallback, useEffect } from 'react';
import { parseStats, applyWin, expireStreak } from '../utils/stats';
import { getTodayKey } from '../utils/game';

const STATS_KEY = 'chain-link-stats';

function readStats() {
  try {
    return parseStats(localStorage.getItem(STATS_KEY));
  } catch {
    return parseStats(null);
  }
}

function saveStats(stats) {
  try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch {}
}

// A streak that lapsed while the player was away shows (and saves) as 0.
function loadStats() {
  return expireStreak(readStats(), getTodayKey());
}

export function useStats() {
  const [stats, setStats] = useState(loadStats);

  useEffect(() => { saveStats(stats); }, [stats]);

  const recordGame = useCallback((dateKey, elapsedSeconds) => {
    setStats((prev) => applyWin(prev, dateKey, elapsedSeconds));
  }, []);

  return { stats, recordGame };
}
