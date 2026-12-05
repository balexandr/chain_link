// Which dates generate-puzzles.mjs may write. Kept separate so it can be
// unit tested without running the generator.
//
// Defaults never touch existing puzzles: --from is the day after the last
// date in puzzles.json and --to is 90 days of puzzles from there. Dates on
// or before today (ET) may already have been played, so writing one needs
// an explicit --force.

const DAY_MS = 86400000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const DEFAULT_DAYS = 90;

export function addDays(dateKey, n) {
  return new Date(Date.parse(`${dateKey}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

export function todayEt(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);
}

export function resolveRange(args, existingKeys, today) {
  const last = [...existingKeys].sort().at(-1);
  const check = (name, value) => {
    if (!DATE_RE.test(value) || Number.isNaN(Date.parse(value))) throw new Error(`${name} must be YYYY-MM-DD, got ${value}`);
    return value;
  };
  const from = check('--from', args.from || (last ? addDays(last, 1) : today));
  const to = check('--to', args.to || addDays(from, DEFAULT_DAYS - 1));
  if (from > to) throw new Error(`--from (${from}) is after --to (${to})`);
  if (from <= today && !args.force) {
    throw new Error(`Refusing to write ${from}: dates on or before today (${today}) may already be played. Pass --force to override.`);
  }
  return { from, to };
}
