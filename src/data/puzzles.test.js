import { describe, it, expect } from 'vitest';
import puzzles from './puzzles.json';
import { isAdjacent, validatePath } from '../utils/game';

const FIRST_DATE = '2026-06-03';
const LAST_4X4_DATE = '2026-09-08';

// Shipped before validatePath became directional (2026-09-22); their
// solutions use a link in reverse, so they cannot be solved today. Both
// dates are long past, and played days are never rewritten.
const LEGACY_UNSOLVABLE = ['2026-06-03', '2026-06-29'];

const dates = Object.keys(puzzles);

function addDays(dateKey, n) {
  return new Date(Date.parse(dateKey + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
}

// Every START -> END route the game would accept (connections only).
function countAcceptedRoutes({ grid, start, end, connections }) {
  const size = grid.length;
  const seen = new Set([String(start)]);
  let count = 0;
  (function walk(cell) {
    if (cell[0] === end[0] && cell[1] === end[1]) { count++; return; }
    for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const next = [cell[0] + dr, cell[1] + dc];
      if (next.some((v) => v < 0 || v >= size) || seen.has(String(next))) continue;
      if (!validatePath([cell, next], grid, connections)) continue;
      seen.add(String(next));
      walk(next);
      seen.delete(String(next));
    }
  })(start);
  return count;
}

describe('puzzles.json', () => {
  it('has one puzzle per day with no gaps, in order', () => {
    expect(dates[0]).toBe(FIRST_DATE);
    dates.forEach((d, i) => expect(d).toBe(addDays(FIRST_DATE, i)));
  });

  it.each(dates)('%s is well formed', (date) => {
    const { grid, start, end, solution, connections } = puzzles[date];
    const size = date <= LAST_4X4_DATE ? 4 : 5;

    expect(grid).toHaveLength(size);
    grid.forEach((row) => expect(row).toHaveLength(size));
    const words = grid.flat();
    words.forEach((w) => expect(w).toMatch(/^[A-Z]+$/));
    expect(new Set(words).size).toBe(words.length);

    if (size === 4) expect(solution).toHaveLength(7);
    else expect([9, 10]).toContain(solution.length);

    expect(solution[0]).toEqual(start);
    expect(solution.at(-1)).toEqual(end);
    expect(new Set(solution.map(String)).size).toBe(solution.length);
    solution.forEach(([r, c]) => {
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(size);
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThan(size);
    });
    for (let i = 1; i < solution.length; i++) {
      expect(isAdjacent(solution[i - 1], solution[i])).toBe(true);
    }
    expect(connections).toHaveLength(solution.length - 1);
  });

  it.each(dates.filter((d) => !LEGACY_UNSOLVABLE.includes(d)))(
    '%s: the listed solution is the only accepted route',
    (date) => {
      const puzzle = puzzles[date];
      expect(validatePath(puzzle.solution, puzzle.grid, puzzle.connections)).toBe(true);
      expect(countAcceptedRoutes(puzzle)).toBe(1);
    },
  );

  it('only the known legacy days are unsolvable', () => {
    const unsolvable = dates.filter((d) => countAcceptedRoutes(puzzles[d]) === 0);
    expect(unsolvable).toEqual(LEGACY_UNSOLVABLE);
  });
});
