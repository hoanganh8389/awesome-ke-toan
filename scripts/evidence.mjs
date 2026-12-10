#!/usr/bin/env node
// Run every skill's golden cases and write one Evidence Ledger record per skill:
// evidence/<skill>/<version>/<run-id>.json  (spec §9.4). Records hold hashes and assertions, never input data.
// --check: run without writing; exit 1 if any critical case fails.
import { readdirSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { execSync } from 'node:child_process';
import { runCases } from '../tests/harness.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
let commit = 'uncommitted';
let dirty = true;
try {
  commit = execSync('git rev-parse HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  dirty = execSync('git status --porcelain -- skills lib tests', { cwd: root }).toString().trim() !== '';
} catch { /* no commit yet */ }

let criticalFail = 0;
for (const skill of readdirSync(join(root, 'skills'))) {
  const g = join(root, 'skills', skill, 'tests', 'golden.mjs');
  if (!existsSync(g)) continue;
  const manifest = JSON.parse(readFileSync(join(root, 'skills', skill, 'manifest.json'), 'utf8'));
  const mod = await import(pathToFileURL(g).href);
  const t0 = Date.now();
  const results = await runCases(mod.cases);
  const assertions = results.flatMap((r) => r.assertions.map((a) => ({ case: r.id, critical: r.critical, name: a.name, pass: a.pass, ...(a.pass ? {} : { expected: a.expected, observed: a.observed }) })));
  const fails = results.filter((r) => !r.pass);
  criticalFail += fails.filter((r) => r.critical).length;
  const runId = `${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}-${randomUUID().slice(0, 8)}`;
  const record = {
    schema: 'awesome-ke-toan/evidence@1',
    run_id: runId,
    skill_id: manifest.id,
    skill: skill,
    skill_version: manifest.version,
    commit,
    worktree_dirty: dirty,
    timestamp: new Date().toISOString(),
    runtime: `node ${process.version} ${process.platform}`,
    model: 'none — deterministic script path; the AI-assisted path (PDF/ảnh, prompt fallback) is not covered by this record',
    command: 'npm run evidence',
    fixtures: (mod.fixtures ?? []).map((p) => ({ fixture_id: basename(p), fixture_hash: sha(p), synthetic: true })),
    cases: results.map((r) => ({ id: r.id, title: r.title, critical: r.critical, pass: r.pass, duration_ms: Math.round(r.duration_ms * 100) / 100, error: r.error ? r.error.split('\n')[0] : null })),
    assertions,
    pass_count: assertions.filter((a) => a.pass).length,
    fail_count: assertions.filter((a) => !a.pass).length,
    duration_ms: Date.now() - t0,
    token_usage_if_available: null,
    manual_baseline_if_measured: null,
    risk: manifest.risk_level,
    review_status: manifest.review_status,
    limitations: manifest.known_limits,
    failure_refs: fails.map((r) => `${r.id}`),
  };
  record.artifact_hash = createHash('sha256').update(JSON.stringify({ ...record, artifact_hash: undefined })).digest('hex');
  const status = `${skill}@${manifest.version}: ${record.pass_count}/${assertions.length} assertions, ${fails.length} failed cases`;
  if (check) { console.log(status); continue; }
  const dir = join(root, 'evidence', skill, manifest.version);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${runId}.json`), JSON.stringify(record, null, 2) + '\n');
  console.log(`${status} → evidence/${skill}/${manifest.version}/${runId}.json`);
}
process.exitCode = criticalFail ? 1 : 0;
