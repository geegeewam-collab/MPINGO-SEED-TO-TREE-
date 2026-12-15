import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// A "use server" file may only export async functions (types are fine). Anything else crashes the page at runtime,
// and the build does not catch it.
describe('use server files', () => {
  const dir = join(process.cwd(), 'src/app/actions');
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
    const src = readFileSync(join(dir, f), 'utf8');
    if (!/^['"]use server['"]/.test(src.trimStart())) continue;
    it(`${f} exports only async functions`, () => {
      const bad = src.split('\n').filter((l) => /^export\s+(const|let|var|function|class|default)\b/.test(l) && !/^export\s+async\s+function\b/.test(l));
      expect(bad).toEqual([]);
    });
  }
});
