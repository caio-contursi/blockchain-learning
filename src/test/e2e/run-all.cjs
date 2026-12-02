// Runs every lab smoke against the local app. Run from the repository root:
//   node src/test/e2e/run-all.cjs
const { execFileSync } = require('node:child_process');
const { readdirSync } = require('node:fs');
const path = require('node:path');
let failed = 0;
for (const file of readdirSync(__dirname).filter((f) => f.endsWith('-smoke.cjs')).sort()) {
  try {
    const out = execFileSync(process.execPath, [path.join(__dirname, file)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    console.log(`PASS ${file}\n${out.trimEnd().replace(/^/gm, '  ')}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${file}\n${String(error.stdout || '') + String(error.stderr || '')}`);
  }
}
process.exitCode = failed ? 1 : 0;
