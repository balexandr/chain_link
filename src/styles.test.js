import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

// CSS Modules rename a bare animation name to a local one, so a module
// that uses a keyframe from global index.css must write global(name).
// Otherwise the animation silently never plays.
const SRC = join(import.meta.dirname, '.');
const keyframesIn = (css) => new Set([...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]));
const globalKeyframes = keyframesIn(readFileSync(join(SRC, 'index.css'), 'utf8'));
const moduleFiles = [
  'App.module.css',
  ...readdirSync(join(SRC, 'components')).filter((f) => f.endsWith('.module.css')).map((f) => `components/${f}`),
];
const KEYWORDS = new Set(['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'infinite', 'both', 'forwards', 'backwards', 'alternate', 'none']);

describe.each(moduleFiles)('%s animations', (file) => {
  const css = readFileSync(join(SRC, file), 'utf8');
  const local = keyframesIn(css);
  const decls = [...css.matchAll(/animation(?:-name)?:\s*([^;]+);/g)].map((m) => m[1]);

  it('only reference keyframes that exist under the name they will get', () => {
    for (const decl of decls) {
      for (const part of decl.split(',')) {
        const global = part.match(/global\(([\w-]+)\)/);
        if (global) {
          expect(globalKeyframes, `${file}: ${part}`).toContain(global[1]);
          continue;
        }
        const name = part.trim().split(/\s+/).find((t) => /^[a-zA-Z_][\w-]*$/.test(t) && !KEYWORDS.has(t));
        if (name) expect(local, `${file}: ${name} must be local or global(${name})`).toContain(name);
      }
    }
  });
});
