import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runCases } from './harness.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
for (const skill of readdirSync(join(root, 'skills'))) {
  const g = join(root, 'skills', skill, 'tests', 'golden.mjs');
  if (!existsSync(g)) continue;
  const { cases } = await import(pathToFileURL(g).href);
  for (const r of await runCases(cases)) {
    test(`${skill} ${r.id} ${r.title}`, () => {
      assert.equal(r.error, null, r.error);
      for (const a of r.assertions) assert.deepEqual(a.observed, a.expected, `${r.id} ${a.name}`);
    });
  }
}
