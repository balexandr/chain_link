// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import puzzles from '../data/puzzles.json';
import { useGameState } from './useGameState';

const STORAGE_KEY = 'chain-link-game-state';
const today = '2026-12-04';
const wrongPath = (p) => [p.start, p.end];

describe('useGameState', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T17:00:00Z')); // noon ET
  });
  afterEach(() => vi.useRealTimers());

  it('starts a fresh game for today', () => {
    const { result } = renderHook(() => useGameState());
    expect(result.current.dateKey).toBe(today);
    expect(result.current.puzzle).toBe(puzzles[today]);
    expect(result.current.gameStatus).toBe('playing');
    expect(result.current.attempts).toBe(0);
  });

  it('wins on the solution and saves winRecorded only once marked', () => {
    const { result } = renderHook(() => useGameState());
    act(() => result.current.submitPath(puzzles[today].solution));
    expect(result.current.gameStatus).toBe('won');
    expect(result.current.winRecorded).toBe(false);
    act(() => result.current.markWinRecorded());
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY))).toMatchObject({ dateKey: today, gameStatus: 'won', winRecorded: true });

    const reloaded = renderHook(() => useGameState());
    expect(reloaded.result.current.gameStatus).toBe('won');
    expect(reloaded.result.current.winRecorded).toBe(true);
  });

  it('falls back to a fresh game when the save is corrupt', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ dateKey: today, attempts: 'lots', gameStatus: 'won', elapsedSeconds: 5, winPath: 7 }));
    const { result } = renderHook(() => useGameState());
    expect(result.current.gameStatus).toBe('playing');
    expect(result.current.attempts).toBe(0);
    expect(result.current.path).toEqual([]);
  });

  it('rolls over to the new puzzle at midnight ET with the tab open', () => {
    vi.setSystemTime(new Date('2026-12-05T04:59:00Z')); // 11:59pm ET Dec 4
    const { result } = renderHook(() => useGameState());
    act(() => result.current.submitPath(puzzles[today].solution));
    expect(result.current.gameStatus).toBe('won');

    act(() => { vi.advanceTimersByTime(2 * 60 * 1000); });
    expect(result.current.dateKey).toBe('2026-12-05');
    expect(result.current.puzzle).toBe(puzzles['2026-12-05']);
    expect(result.current.gameStatus).toBe('playing');
    expect(result.current.attempts).toBe(0);
    expect(result.current.path).toEqual([]);
    expect(result.current.winRecorded).toBe(false);
    expect(result.current.timerRunning).toBe(true);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).dateKey).toBe('2026-12-05');
  });

  it('a rollover never saves yesterday\'s progress under the new date', () => {
    vi.setSystemTime(new Date('2026-12-05T04:59:50Z'));
    const { result } = renderHook(() => useGameState());
    act(() => result.current.submitPath(wrongPath(puzzles[today])));
    expect(result.current.attempts).toBe(1);
    act(() => { vi.advanceTimersByTime(30 * 1000); });
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    expect(saved.dateKey).toBe('2026-12-05');
    expect(saved.attempts).toBe(0);
  });
});
