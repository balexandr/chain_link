import { describe, it, expect } from 'vitest';
import { getDefaultStats, parseStats, isConsecutiveDay, applyWin, expireStreak } from './stats';

describe('parseStats', () => {
  it('falls back to defaults for missing or corrupt data', () => {
    expect(parseStats(null)).toEqual(getDefaultStats());
    expect(parseStats('{oops')).toEqual(getDefaultStats());
    expect(parseStats('null')).toEqual(getDefaultStats());
  });

  it('drops corrupt fields and keeps good ones', () => {
    const stats = parseStats(JSON.stringify({ gamesPlayed: 'x', maxStreak: 4, bestTime: -3, lastCompletedDate: 7, junk: 1 }));
    expect(stats).toEqual({ ...getDefaultStats(), maxStreak: 4 });
    expect(parseStats('"hello"')).toEqual(getDefaultStats());
    expect(parseStats('[1,2]')).toEqual(getDefaultStats());
  });

  it('fills fields missing from older saves', () => {
    const stats = parseStats(JSON.stringify({ gamesPlayed: 3, gamesWon: 3 }));
    expect(stats).toEqual({ ...getDefaultStats(), gamesPlayed: 3, gamesWon: 3 });
  });
});

describe('isConsecutiveDay', () => {
  it('is true only for dates one day apart', () => {
    expect(isConsecutiveDay('2026-12-03', '2026-12-04')).toBe(true);
    expect(isConsecutiveDay('2026-12-31', '2027-01-01')).toBe(true);
    expect(isConsecutiveDay('2026-12-04', '2026-12-04')).toBe(false);
    expect(isConsecutiveDay('2026-12-02', '2026-12-04')).toBe(false);
    expect(isConsecutiveDay(null, '2026-12-04')).toBe(false);
  });
});

describe('applyWin', () => {
  it('records a first win', () => {
    const next = applyWin(getDefaultStats(), '2026-12-04', 90);
    expect(next).toEqual({
      gamesPlayed: 1, gamesWon: 1, currentStreak: 1, maxStreak: 1,
      bestTime: 90, totalTime: 90, lastCompletedDate: '2026-12-04',
    });
  });

  it('extends the streak on the next day and keeps the best time', () => {
    let s = applyWin(getDefaultStats(), '2026-12-03', 90);
    s = applyWin(s, '2026-12-04', 120);
    expect(s.currentStreak).toBe(2);
    expect(s.maxStreak).toBe(2);
    expect(s.bestTime).toBe(90);
    expect(s.totalTime).toBe(210);
  });

  it('resets the streak after a missed day but keeps the max', () => {
    let s = applyWin(getDefaultStats(), '2026-12-01', 60);
    s = applyWin(s, '2026-12-02', 60);
    s = applyWin(s, '2026-12-04', 30);
    expect(s.currentStreak).toBe(1);
    expect(s.maxStreak).toBe(2);
    expect(s.bestTime).toBe(30);
  });

  it('ignores a second win on the same day', () => {
    const s = applyWin(getDefaultStats(), '2026-12-04', 60);
    expect(applyWin(s, '2026-12-04', 10)).toBe(s);
  });

  it('does not mutate the previous stats', () => {
    const prev = getDefaultStats();
    applyWin(prev, '2026-12-04', 60);
    expect(prev).toEqual(getDefaultStats());
  });
});

describe('expireStreak', () => {
  const base = { ...getDefaultStats(), gamesPlayed: 5, gamesWon: 5, currentStreak: 3, maxStreak: 4 };

  it('keeps a streak whose last win was today or yesterday', () => {
    const today = { ...base, lastCompletedDate: '2026-12-04' };
    const yesterday = { ...base, lastCompletedDate: '2026-12-03' };
    expect(expireStreak(today, '2026-12-04')).toBe(today);
    expect(expireStreak(yesterday, '2026-12-04')).toBe(yesterday);
  });

  it('zeroes a lapsed streak but never touches maxStreak', () => {
    const stale = { ...base, lastCompletedDate: '2026-12-01' };
    expect(expireStreak(stale, '2026-12-04')).toEqual({ ...stale, currentStreak: 0 });
    expect(expireStreak(stale, '2026-12-04').maxStreak).toBe(4);
  });

  it('then the next win starts a new streak of 1', () => {
    const stale = expireStreak({ ...base, lastCompletedDate: '2026-12-01' }, '2026-12-04');
    expect(applyWin(stale, '2026-12-04', 60).currentStreak).toBe(1);
  });
});
