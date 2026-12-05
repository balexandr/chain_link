import { useState, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import puzzles from '../data/puzzles.json';
import { getTodayKey, getPuzzleNumber, parseSavedState, validatePath, endsAt, buildShareText } from '../utils/game';

const STORAGE_KEY = 'chain-link-game-state';
// How often an open tab checks whether midnight ET has passed.
const DATE_CHECK_MS = 15000;

function loadState(dateKey, gridSize) {
  try {
    return parseSavedState(localStorage.getItem(STORAGE_KEY), dateKey, gridSize);
  } catch { return null; }
}

function saveState(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

// Today's ET date, re-checked on a timer and when the tab comes back into
// view, so a tab left open overnight rolls over to the new puzzle.
function useTodayKey() {
  const [dateKey, setDateKey] = useState(getTodayKey);
  useEffect(() => {
    const check = () => setDateKey(getTodayKey());
    const id = setInterval(check, DATE_CHECK_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return dateKey;
}

export function useGameState() {
  const dateKey = useTodayKey();
  const puzzle = puzzles[dateKey] || null;
  const puzzleNumber = getPuzzleNumber(dateKey);

  const [path, setPathState] = useState([]);
  const [gameStatus, setGameStatus] = useState('playing');
  const [attempts, setAttempts] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [winPath, setWinPath] = useState(null);
  // Whether the once-per-day win side effects (stats, history, share-all)
  // have run for today's win. Saved so a reload doesn't repeat them.
  const [winRecorded, setWinRecorded] = useState(false);
  // The day the state above belongs to; null until the first load.
  const [loadedDateKey, setLoadedDateKey] = useState(null);

  const timerRef = useRef(null);
  const elapsedRef = useRef(0);

  useEffect(() => {
    if (timerRunning) {
      timerRef.current = setInterval(() => {
        elapsedRef.current += 1;
        setElapsedSeconds(elapsedRef.current);
      }, 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [timerRunning]);

  // Load the day's saved progress, or start fresh. Runs on mount and again
  // when the date rolls over, so nothing carries over from yesterday.
  // Layout effect so a stale board is never painted on the new day.
  useLayoutEffect(() => {
    const saved = puzzle ? loadState(dateKey, puzzle.grid.length) : null;
    elapsedRef.current = saved?.elapsedSeconds ?? 0;
    setElapsedSeconds(elapsedRef.current);
    setAttempts(saved?.attempts ?? 0);
    setGameStatus(saved?.gameStatus ?? 'playing');
    setWinPath(saved?.winPath ?? null);
    setPathState(saved?.winPath ?? []);
    setWinRecorded(saved?.winRecorded ?? false);
    setTimerRunning(!!puzzle && (saved?.gameStatus ?? 'playing') === 'playing');
    setLoadedDateKey(dateKey);
  }, [dateKey]);

  const initialized = loadedDateKey !== null;
  const ready = loadedDateKey === dateKey;

  useEffect(() => {
    if (!ready || !puzzle) return;
    saveState({ dateKey, attempts, gameStatus, elapsedSeconds, winPath, winRecorded });
  }, [ready, attempts, gameStatus, elapsedSeconds, winPath, winRecorded]);

  const setPath = useCallback((newPath) => {
    if (gameStatus !== 'playing') return;
    setPathState(newPath);
  }, [gameStatus]);

  const resetPath = useCallback(() => {
    if (gameStatus !== 'playing') return;
    setPathState([]);
  }, [gameStatus]);

  const submitPath = useCallback((currentPath) => {
    if (!puzzle || gameStatus !== 'playing') return;
    if (!endsAt(currentPath, puzzle.end)) return;

    setAttempts((a) => a + 1);
    if (validatePath(currentPath, puzzle.grid, puzzle.connections)) {
      setTimerRunning(false);
      setGameStatus('won');
      setWinPath(currentPath);
      setPathState(currentPath);
    } else {
      // Leave the wrong path up briefly, then clear it.
      setTimeout(() => setPathState([]), 600);
    }
  }, [puzzle, gameStatus]);

  const markWinRecorded = useCallback(() => setWinRecorded(true), []);

  const generateShareText = useCallback(() => {
    if (!puzzle || !winPath) return '';
    return buildShareText({ puzzleNumber, elapsedSeconds, attempts });
  }, [puzzle, winPath, elapsedSeconds, attempts, puzzleNumber]);

  return {
    puzzle,
    gameStatus,
    path: winPath && gameStatus === 'won' ? winPath : path,
    attempts,
    initialized,
    ready,
    dateKey,
    puzzleNumber,
    elapsedSeconds,
    timerRunning,
    winRecorded,
    markWinRecorded,
    submitPath,
    resetPath,
    setPath,
    generateShareText,
  };
}
