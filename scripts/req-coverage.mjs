// Checks that every requirement in docs/requirements.md that is a Must, is checked by Test
// and is marked Met has at least one test under src/test that carries its ID
// (in the test name or in a "Covers: ID" comment). Also flags IDs used in tests
// that are not in the requirements list. Run: node scripts/req-coverage.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const reqFile = join(root, 'docs', 'requirements.md');
const testDir = join(root, 'src', 'test');

const rows = readFileSync(reqFile, 'utf8')
  .split(/\r?\n/)
  .filter((line) => /^\|\s*[A-Z]{2,4}-\d{2}\s*\|/.test(line))
  .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
  .map(([id, text, priority, check, , status]) => ({ id, text, priority, check, status }));

if (rows.length === 0) {
  console.error('No requirements found in docs/requirements.md');
  process.exit(1);
}

const prefixes = [...new Set(rows.map((r) => r.id.split('-')[0]))].join('|');
const idPattern = new RegExp(`\\b(?:${prefixes})-\\d{2}\\b`, 'g');
const known = new Set(rows.map((r) => r.id));
const found = new Map();

const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(java|mjs|cjs|js|ts)$/.test(name)) {
      for (const id of readFileSync(path, 'utf8').match(idPattern) ?? []) {
        if (!found.has(id)) found.set(id, new Set());
        found.get(id).add(relative(root, path));
      }
    }
  }
};
walk(testDir);

const problems = [];
for (const r of rows) {
  if (r.priority === 'Must' && r.check === 'Test' && r.status === 'Met' && !found.has(r.id)) {
    problems.push(`${r.id} is a Met Must requirement but no test carries its ID: ${r.text}`);
  }
}
for (const [id, files] of found) {
  if (!known.has(id)) problems.push(`${id} is used in ${[...files].join(', ')} but is not in docs/requirements.md`);
}

for (const r of rows) {
  const files = found.get(r.id);
  console.log(`${r.id.padEnd(7)} ${r.priority.padEnd(6)} ${r.check.padEnd(6)} ${r.status.padEnd(11)} ${files ? [...files].length + ' test file(s)' : '-'}`);
}

if (problems.length > 0) {
  console.error(`\nRequirement coverage failed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('\nRequirement coverage passed.');
