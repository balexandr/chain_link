import { describe, it, expect } from 'vitest';
import {
  getTodayKey, getPuzzleNumber, parseSavedState, isAdjacent, validatePath,
  endsAt, formatTime, getAccuracy, buildShareText, addDays, msUntilNextEtMidnight,
  formatDuration, extendPath,
} from './game';

const HOUR = 3600000;

describe('getTodayKey', () => {
  it('uses Eastern time, not UTC', () => {
    // 03:00 UTC on Jan 2 is still Jan 1 in New York (EST, UTC-5).
    expect(getTodayKey(new Date('2027-01-02T03:00:00Z'))).toBe('2027-01-01');
    expect(getTodayKey(new Date('2027-01-02T05:00:00Z'))).toBe('2027-01-02');
  });

  it('follows daylight saving (EDT, UTC-4)', () => {
    expect(getTodayKey(new Date('2026-07-02T03:59:00Z'))).toBe('2026-07-01');
    expect(getTodayKey(new Date('2026-07-02T04:00:00Z'))).toBe('2026-07-02');
  });
});

describe('getPuzzleNumber', () => {
  it('counts 2026-06-09 as #1', () => {
    expect(getPuzzleNumber('2026-06-09')).toBe(1);
    expect(getPuzzleNumber('2026-06-10')).toBe(2);
    expect(getPuzzleNumber('2026-12-04')).toBe(179);
  });

  it('is not thrown off by a DST change', () => {
    expect(getPuzzleNumber('2026-11-02') - getPuzzleNumber('2026-10-31')).toBe(2);
    expect(getPuzzleNumber('2027-03-15') - getPuzzleNumber('2027-03-13')).toBe(2);
  });
});

describe('parseSavedState', () => {
  const saved = { dateKey: '2026-12-04', attempts: 2, gameStatus: 'playing', elapsedSeconds: 30, winPath: null, winRecorded: false };
  const raw = (over) => JSON.stringify({ ...saved, ...over });

  it('returns state saved today', () => {
    expect(parseSavedState(raw(), '2026-12-04', 5)).toEqual(saved);
  });

  it('ignores state from another day', () => {
    expect(parseSavedState(raw(), '2026-12-05')).toBeNull();
  });

  it('ignores missing or unparseable data', () => {
    expect(parseSavedState(null, '2026-12-04')).toBeNull();
    expect(parseSavedState('null', '2026-12-04')).toBeNull();
    expect(parseSavedState('42', '2026-12-04')).toBeNull();
    expect(parseSavedState('{not json', '2026-12-04')).toBeNull();
  });

  it('rejects wrong shapes instead of crashing later', () => {
    expect(parseSavedState(raw({ attempts: -1 }), '2026-12-04')).toBeNull();
    expect(parseSavedState(raw({ attempts: '2' }), '2026-12-04')).toBeNull();
    expect(parseSavedState(raw({ elapsedSeconds: 1.5 }), '2026-12-04')).toBeNull();
    expect(parseSavedState(raw({ gameStatus: 'lost' }), '2026-12-04')).toBeNull();
    expect(parseSavedState(raw({ winPath: 'x' }), '2026-12-04')).toBeNull();
    expect(parseSavedState(raw({ winPath: [[0, 0], [0, 9]] }), '2026-12-04', 5)).toBeNull();
    expect(parseSavedState(raw({ gameStatus: 'won', winPath: null }), '2026-12-04')).toBeNull();
  });

  it('treats an older won save without winRecorded as already recorded', () => {
    const old = JSON.stringify({ dateKey: '2026-12-04', attempts: 1, gameStatus: 'won', elapsedSeconds: 9, winPath: [[0, 0], [0, 1]] });
    expect(parseSavedState(old, '2026-12-04', 5).winRecorded).toBe(true);
    const playing = JSON.stringify({ dateKey: '2026-12-04', attempts: 0, gameStatus: 'playing', elapsedSeconds: 9, winPath: null });
    expect(parseSavedState(playing, '2026-12-04', 5).winRecorded).toBe(false);
  });
});

describe('addDays', () => {
  it('crosses month, year and DST boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-14', 1)).toBe('2027-03-15');
    expect(addDays('2026-12-04', -1)).toBe('2026-12-03');
  });
});

describe('msUntilNextEtMidnight', () => {
  const at = (iso) => msUntilNextEtMidnight(new Date(iso));

  it('counts to midnight New York time (EST)', () => {
    // 5pm EST
    expect(at('2026-12-04T22:00:00Z')).toBe(7 * HOUR);
    expect(at('2026-12-05T04:59:59Z')).toBe(1000);
    expect(at('2026-12-05T05:00:00Z')).toBe(24 * HOUR);
  });

  it('counts to midnight in summer (EDT)', () => {
    expect(at('2026-07-01T20:00:00Z')).toBe(8 * HOUR);
  });

  it('handles the 23-hour spring-forward day', () => {
    // 1am EST on 2026-03-08; clocks jump at 2am, next midnight is 22h away.
    expect(at('2026-03-08T06:00:00Z')).toBe(22 * HOUR);
    expect(at('2026-03-08T04:30:00Z')).toBe(HOUR / 2);
  });

  it('handles the 25-hour fall-back day', () => {
    // Midnight EDT starting 2026-11-01; the day lasts 25 hours.
    expect(at('2026-11-01T04:00:00Z')).toBe(25 * HOUR);
    expect(at('2026-11-01T03:59:00Z')).toBe(60000);
  });

  it('does not depend on the viewer\'s time zone', () => {
    const tz = process.env.TZ;
    try {
      for (const zone of ['Asia/Tokyo', 'America/Los_Angeles', 'UTC']) {
        process.env.TZ = zone;
        expect(at('2026-12-04T22:00:00Z')).toBe(7 * HOUR);
      }
    } finally {
      if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
    }
  });
});

describe('isAdjacent', () => {
  it('allows up, down, left, right', () => {
    expect(isAdjacent([2, 2], [1, 2])).toBe(true);
    expect(isAdjacent([2, 2], [3, 2])).toBe(true);
    expect(isAdjacent([2, 2], [2, 1])).toBe(true);
    expect(isAdjacent([2, 2], [2, 3])).toBe(true);
  });

  it('rejects diagonals, jumps and the same cell', () => {
    expect(isAdjacent([2, 2], [3, 3])).toBe(false);
    expect(isAdjacent([2, 2], [2, 4])).toBe(false);
    expect(isAdjacent([2, 2], [2, 2])).toBe(false);
  });
});

describe('validatePath', () => {
  const grid = [
    ['FIRE', 'PLACE'],
    ['DOOR', 'MAT'],
  ];
  const connections = [['FIRE', 'PLACE'], ['PLACE', 'MAT']];

  it('accepts a path whose steps are listed connections', () => {
    expect(validatePath([[0, 0], [0, 1], [1, 1]], grid, connections)).toBe(true);
  });

  it('is directional: B -> A does not count for A -> B', () => {
    expect(validatePath([[1, 1], [0, 1], [0, 0]], grid, connections)).toBe(false);
  });

  it('rejects a step that is not a connection', () => {
    expect(validatePath([[0, 0], [1, 0]], grid, connections)).toBe(false);
  });

  it('treats a single cell as trivially valid', () => {
    expect(validatePath([[0, 0]], grid, connections)).toBe(true);
  });
});

describe('extendPath', () => {
  const path = [[0, 0], [0, 1]];

  it('adds an unvisited neighbor', () => {
    expect(extendPath(path, [1, 1])).toEqual([[0, 0], [0, 1], [1, 1]]);
  });

  it('steps back when dragging onto the previous cell', () => {
    expect(extendPath(path, [0, 0])).toEqual([[0, 0]]);
  });

  it('returns the same array for no-op moves', () => {
    expect(extendPath(path, [0, 1])).toBe(path);
    expect(extendPath(path, [2, 2])).toBe(path);
    expect(extendPath([], [0, 0])).toEqual([]);
    const loop = [[0, 0], [0, 1], [1, 1], [1, 0]];
    expect(extendPath(loop, [0, 0])).toBe(loop);
  });
});

describe('endsAt', () => {
  it('checks the last cell', () => {
    expect(endsAt([[0, 0], [0, 1]], [0, 1])).toBe(true);
    expect(endsAt([[0, 0], [0, 1]], [0, 0])).toBe(false);
    expect(endsAt([], [0, 0])).toBe(false);
  });
});

describe('formatTime', () => {
  it('formats mm:ss', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(65)).toBe('01:05');
    expect(formatTime(3599)).toBe('59:59');
    expect(formatTime(6000)).toBe('100:00');
  });

  it('shows --:-- when there is no time', () => {
    expect(formatTime(null)).toBe('--:--');
    expect(formatTime(undefined)).toBe('--:--');
  });
});

describe('formatDuration', () => {
  it('fits a narrow tile', () => {
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(60)).toBe('1m');
    expect(formatDuration(3599)).toBe('59m');
    expect(formatDuration(3600 * 12 + 5)).toBe('12h');
    expect(formatDuration(null)).toBe('0s');
  });
});

describe('getAccuracy', () => {
  it('is 100% on the first try and 1/attempts after', () => {
    expect(getAccuracy(0)).toBe(100);
    expect(getAccuracy(1)).toBe(100);
    expect(getAccuracy(2)).toBe(50);
    expect(getAccuracy(3)).toBe(33);
  });
});

describe('buildShareText', () => {
  it('matches the shared share-text format', () => {
    expect(buildShareText({ puzzleNumber: 179, elapsedSeconds: 83, attempts: 1 }))
      .toBe('Chain Link #179 🔗\n⏱ 01:23  •  1 attempt  •  🎯 100%');
    expect(buildShareText({ puzzleNumber: 7, elapsedSeconds: 5, attempts: 4 }))
      .toBe('Chain Link #7 🔗\n⏱ 00:05  •  4 attempts  •  🎯 25%');
  });
});
