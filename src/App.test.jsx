// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { StrictMode } from 'react';
import { render, cleanup, act } from '@testing-library/react';
import puzzles from './data/puzzles.json';

vi.mock('./lib/history', () => ({ recordHistory: vi.fn() }));
vi.mock('./utils/leaderboard', () => ({
  fetchTodayBoard: vi.fn(() => Promise.resolve({ rows: [], config: null })),
  findMyRow: vi.fn(() => null),
  wouldQualify: vi.fn(() => false),
}));
vi.mock('./utils/shareAll', async (orig) => ({ ...(await orig()), recordTodayShare: vi.fn() }));

const { default: App } = await import('./App');
const { recordHistory } = await import('./lib/history');
const { recordTodayShare } = await import('./utils/shareAll');
const { fetchTodayBoard } = await import('./utils/leaderboard');

const today = '2026-12-04';
const STATE_KEY = 'chain-link-game-state';
const STATS_KEY = 'chain-link-stats';

function seedWonUnrecorded() {
  localStorage.setItem(STATE_KEY, JSON.stringify({
    dateKey: today, attempts: 1, gameStatus: 'won', elapsedSeconds: 42,
    winPath: puzzles[today].solution, winRecorded: false,
  }));
  localStorage.setItem('chain-link-how-to-play-seen', '1');
}

describe('win side effects', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T17:00:00Z'));
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('fire once for a win, and not again after a reload', async () => {
    seedWonUnrecorded();
    render(<StrictMode><App /></StrictMode>);
    await act(async () => { vi.advanceTimersByTime(2500); });

    expect(recordHistory).toHaveBeenCalledTimes(1);
    expect(recordTodayShare).toHaveBeenCalledTimes(1);
    expect(fetchTodayBoard).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem(STATS_KEY)).gamesPlayed).toBe(1);
    expect(JSON.parse(localStorage.getItem(STATE_KEY)).winRecorded).toBe(true);

    cleanup();
    render(<StrictMode><App /></StrictMode>);
    await act(async () => { vi.advanceTimersByTime(2500); });

    expect(recordHistory).toHaveBeenCalledTimes(1);
    expect(recordTodayShare).toHaveBeenCalledTimes(1);
    expect(fetchTodayBoard).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem(STATS_KEY)).gamesPlayed).toBe(1);
  });

  it('show a lapsed streak as 0 and save that', () => {
    localStorage.setItem('chain-link-how-to-play-seen', '1');
    localStorage.setItem(STATS_KEY, JSON.stringify({
      gamesPlayed: 9, gamesWon: 9, currentStreak: 5, maxStreak: 6, bestTime: 30, totalTime: 900, lastCompletedDate: '2026-12-01',
    }));
    render(<App />);
    const saved = JSON.parse(localStorage.getItem(STATS_KEY));
    expect(saved.currentStreak).toBe(0);
    expect(saved.maxStreak).toBe(6);
  });
});
