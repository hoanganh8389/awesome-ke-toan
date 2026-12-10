// Shared golden-case runner. Used by node:test (tests/golden.test.mjs) and by the evidence writer.
import { isDeepStrictEqual } from 'node:util';

export async function runCases(cases) {
  const results = [];
  for (const c of cases) {
    const started = process.hrtime.bigint();
    let out; let error = null;
    try { out = await c.run(); } catch (e) { error = String(e?.stack ?? e); }
    const assertions = c.checks.map(([name, get, expected]) => {
      if (error) return { name, pass: false, expected, observed: 'ERROR' };
      let observed;
      try { observed = get(out); } catch (e) { observed = `ERROR: ${e.message}`; }
      return { name, pass: isDeepStrictEqual(observed, expected), expected, observed };
    });
    results.push({ id: c.id, title: c.title, critical: c.critical, error, assertions, pass: !error && assertions.every((a) => a.pass), duration_ms: Number(process.hrtime.bigint() - started) / 1e6 });
  }
  return results;
}
