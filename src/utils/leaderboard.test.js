import { describe, it, expect, vi } from 'vitest';

vi.mock('../lib/supabase', () => ({ supabase: null, getDeviceId: () => 'device-1' }));

const { sortRows, wouldQualify, findMyRow, fetchTodayBoard, LEADERBOARD_SIZE } = await import('./leaderboard');

const asc = { sort_direction: 'asc', tiebreak_direction: null };

describe('sortRows', () => {
  it('sorts by score in the configured direction', () => {
    const rows = [{ score: 90 }, { score: 30 }, { score: 60 }];
    expect(sortRows(rows, asc).map((r) => r.score)).toEqual([30, 60, 90]);
    expect(sortRows(rows, { sort_direction: 'desc' }).map((r) => r.score)).toEqual([90, 60, 30]);
  });

  it('does not mutate the input', () => {
    const rows = [{ score: 2 }, { score: 1 }];
    sortRows(rows, asc);
    expect(rows.map((r) => r.score)).toEqual([2, 1]);
  });
});

describe('wouldQualify', () => {
  it('qualifies while the board has room', () => {
    expect(wouldQualify(999, [{ score: 1 }], asc)).toBe(true);
  });

  it('needs to beat a full board (lower time wins)', () => {
    const full = Array.from({ length: LEADERBOARD_SIZE }, (_, i) => ({ score: 10 * (i + 1) }));
    const worst = full.at(-1).score;
    expect(wouldQualify(worst - 1, full, asc)).toBe(true);
    expect(wouldQualify(worst, full, asc)).toBe(true);
    expect(wouldQualify(worst + 1, full, asc)).toBe(false);
  });
});

describe('findMyRow', () => {
  it('finds this device\'s row', () => {
    const rows = [{ device_id: 'other' }, { device_id: 'device-1' }];
    expect(findMyRow('chain-link', rows)).toBe(rows[1]);
    expect(findMyRow('chain-link', [{ device_id: 'other' }])).toBeNull();
  });
});

describe('fetchTodayBoard', () => {
  it('returns an empty board when Supabase is not configured', async () => {
    expect(await fetchTodayBoard('chain-link', '2026-12-04')).toEqual({ rows: [], config: null });
  });
});
