import { describe, it, expect, beforeEach } from 'vitest';
import { recordTodayShare, getCompletedTodayCount, buildShareAllText, TOTAL_GAMES } from './shareAll';

// Minimal document.cookie: setting "name=value; attrs" stores name=value,
// reading returns "a=1; b=2" like a browser does.
function installCookieJar() {
  const jar = new Map();
  globalThis.document = {
    get cookie() {
      return [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    },
    set cookie(str) {
      const [pair] = str.split(';');
      const i = pair.indexOf('=');
      jar.set(pair.slice(0, i).trim(), pair.slice(i + 1));
    },
  };
}

describe('share all completed', () => {
  beforeEach(installCookieJar);

  it('counts nothing before any game is finished', () => {
    expect(getCompletedTodayCount('2026-12-04')).toBe(0);
    expect(buildShareAllText('2026-12-04')).toBe('');
  });

  it('stitches today\'s share texts together under a header', () => {
    recordTodayShare('chainlink', '2026-12-04', 'Chain Link #179 🔗');
    recordTodayShare('knot', '2026-12-04', 'Knot result');
    expect(getCompletedTodayCount('2026-12-04')).toBe(2);
    expect(buildShareAllText('2026-12-04')).toBe(
      `Noodle Games: 2/${TOTAL_GAMES} solved today 🍜\n\nChain Link #179 🔗\n\nKnot result`,
    );
  });

  it('ignores results from another day', () => {
    recordTodayShare('chainlink', '2026-12-03', 'yesterday');
    expect(getCompletedTodayCount('2026-12-04')).toBe(0);
  });
});
