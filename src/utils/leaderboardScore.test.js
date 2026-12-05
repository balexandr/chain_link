import { describe, it, expect } from 'vitest';
import { toLeaderboardScore } from './leaderboardScore';

describe('toLeaderboardScore', () => {
  it('scores by solve time in seconds, shown as mm:ss', () => {
    expect(toLeaderboardScore(83)).toEqual({ score: 83, tiebreak: null, scoreDisplay: '01:23' });
    expect(toLeaderboardScore(0)).toEqual({ score: 0, tiebreak: null, scoreDisplay: '00:00' });
  });
});
