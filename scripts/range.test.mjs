import { describe, it, expect } from 'vitest';
import { resolveRange, addDays, todayEt, DEFAULT_DAYS } from './range.mjs';

const existing = ['2026-12-03', '2026-12-04', '2026-12-05'];
const today = '2026-12-04';

describe('resolveRange', () => {
  it('defaults to new dates only, starting after the last puzzle', () => {
    expect(resolveRange({}, existing, today)).toEqual({ from: '2026-12-06', to: addDays('2026-12-06', DEFAULT_DAYS - 1) });
  });

  it('accepts an explicit future range, including regenerating future days', () => {
    expect(resolveRange({ from: '2026-12-05', to: '2026-12-05' }, existing, today)).toEqual({ from: '2026-12-05', to: '2026-12-05' });
  });

  it('refuses today or earlier without --force', () => {
    expect(() => resolveRange({ from: '2026-12-04' }, existing, today)).toThrow(/--force/);
    expect(() => resolveRange({ from: '2026-09-09', to: '2026-12-31' }, existing, today)).toThrow(/--force/);
    expect(resolveRange({ from: '2026-12-04', to: '2026-12-04', force: true }, existing, today).from).toBe('2026-12-04');
  });

  it('rejects bad input', () => {
    expect(() => resolveRange({ from: '2027-01-02', to: '2027-01-01' }, existing, today)).toThrow(/after/);
    expect(() => resolveRange({ from: 'tomorrow' }, existing, today)).toThrow(/YYYY-MM-DD/);
    expect(() => resolveRange({ from: true }, existing, today)).toThrow(/YYYY-MM-DD/);
  });
});

describe('todayEt', () => {
  it('uses New York time', () => {
    expect(todayEt(new Date('2027-01-02T03:00:00Z'))).toBe('2027-01-01');
  });
});
