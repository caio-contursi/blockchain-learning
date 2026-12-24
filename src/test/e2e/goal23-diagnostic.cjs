// Goal 23 P5 journeys: 12-question first diagnostic (ASM-07), Confirm spacing, compact coloured results and the
// separate protected answer review (ASM-08).
// Usage: node goal23-diagnostic.cjs [baseUrl]   (default http://localhost:8080; the backend must be the Goal 23 build)
// STATIC_ROOT=<repo root> serves that tree's front end over the running backend (see serve-worktree.cjs).
// The older-report journey changes one run with `docker exec blocolab-postgres psql` (skipped if docker is missing).
// Without Docker, set PSQL to a psql program and PGHOST, PGPORT, PGUSER and PGDATABASE to the app's database.
// Screenshots go to src/test/e2e/target/e2e/goal23-diagnostic-*.png.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright-core');
const { serveWorktree } = require('./serve-worktree.cjs');

const base = process.argv[2] || 'http://localhost:8080';
const shots = path.join(__dirname, 'target', 'e2e');
fs.mkdirSync(shots, { recursive: true });
const results = [];

async function journey(id, name, fn) {
  try {
    const skipped = await fn(); // a journey returns the reason when it cannot run
    results.push({ id, name, status: skipped ? 'skipped' : 'passed' });
    console.log(skipped ? `SKIP ${id} ${name} (${skipped})` : `PASS ${id} ${name}`);
  } catch (error) {
    results.push({ id, name, status: 'failed', error: error.message });
    console.log(`FAIL ${id} ${name}\n  ${error.message.split('\n').join('\n  ')}`);
  }
}

const settle = (page) => page.waitForFunction(() => document.querySelector('#main')?.getAttribute('aria-busy') !== 'true'
  && document.querySelector('#main h1') && !document.querySelector('[data-auth-pending]')
  && !document.querySelector('#main .first-diagnostic > [role="status"]'));

async function openPage(browser, { width = 1211, height = 849, hash = '#inicio', lang = 'en', token = null, theme = 'light' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (error) => page.errors.push(error.message));
  if (process.env.STATIC_ROOT) await serveWorktree(page, process.env.STATIC_ROOT);
  await page.addInitScript(([language, value, mode]) => {
    if (sessionStorage.getItem('g23d-seeded')) return;
    sessionStorage.setItem('g23d-seeded', '1');
    localStorage.setItem('blocolab.language', language);
    localStorage.setItem('blocolab.theme', mode);
    localStorage.setItem('blocolab.labTutorial', 'skipped');
    if (value) localStorage.setItem('bloco-lab-auth-token', value);
  }, [lang, token, theme]);
  await page.goto(`${base}/${hash}`);
  await settle(page);
  return page;
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const password = 'Bl0ck!Lab-Goal23d';
  const stamp = Date.now().toString(36).slice(-6);
  const api = async (url, options = {}) => fetch(base + url, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) } });
  const accounts = [];
  const register = async (suffix) => {
    const nickname = `g23d${stamp}${suffix}`;
    const response = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ nickname, password, language: 'en' }) });
    assert.equal(response.status, 202, `register ${nickname}`);
    const token = (await (await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ nickname, password }) })).json()).token;
    accounts.push(nickname);
    return { nickname, token };
  };
  const finishByApi = async (token) => {
    const auth = { Authorization: `Bearer ${token}` };
    let state = await (await api('/api/assessments/first-diagnostic', { method: 'POST', headers: auth })).json();
    for (let i = 0; state.question && i < 40; i += 1) {
      const answer = { questionId: state.question.id, selectedOption: i % 2, responseTimeMs: 4000, optionSwitches: 0 };
      state = await (await api('/api/assessments/first-diagnostic/answer', { method: 'POST', headers: auth, body: JSON.stringify(answer) })).json();
    }
    return state;
  };

  let owner = null;

  await journey('ASM-07', '1211 px: the learner answers 12 questions in the browser, 20 px above Confirm answer', async () => {
    owner = await register('own');
    const page = await openPage(browser, { hash: '#primeiro-diagnostico', token: owner.token });
    await page.locator('[data-diagnostic-start]').click();
    for (let number = 1; number <= 12; number += 1) {
      await page.waitForSelector('[data-diagnostic-form]');
      const position = await page.locator('#first-diagnostic-position').textContent();
      assert.equal(position.trim(), `Question ${number} of 12`);
      await page.evaluate(() => Promise.race([
        new Promise((resolve) => setTimeout(resolve, 2000)),
        Promise.all(document.querySelector('[data-diagnostic-form]').getAnimations({ subtree: true })
          .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
          .map((animation) => animation.finished.catch(() => null))),
      ]));
      const gap = await page.evaluate(() => {
        const choices = [...document.querySelectorAll('[data-diagnostic-option]')];
        const last = choices.at(-1).getBoundingClientRect();
        const confirm = document.querySelector('[data-diagnostic-form] [type="submit"]').getBoundingClientRect();
        return confirm.top - last.bottom;
      });
      assert.ok(gap >= 16 && gap <= 24, `question ${number}: gap above Confirm answer is ${gap} px`);
      if (number === 12) await page.screenshot({ path: path.join(shots, 'goal23-diagnostic-question-12-of-12.png') });
      await page.keyboard.press(String((number % 2) + 1));
      await page.locator('[data-diagnostic-form] [type="submit"]').click();
      await page.waitForFunction((n) => {
        const p = document.querySelector('#first-diagnostic-position');
        return !p || !p.textContent.includes(`Question ${n} of`);
      }, number);
    }
    await page.waitForSelector('.diagnostic-report');
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  for (const theme of ['light', 'dark']) {
    await journey('ASM-08', `${theme}: results are compact and coloured and hold no answer key until Review`, async () => {
      assert.ok(owner, 'needs the owner from the first journey');
      const page = await openPage(browser, { hash: '#primeiro-diagnostico', token: owner.token, theme });
      await page.waitForSelector('.diagnostic-report');
      const summary = await (await api('/api/assessments/first-diagnostic/current', { headers: { Authorization: `Bearer ${owner.token}` } })).text();
      assert.match(summary, /"status":"completed"/);
      assert.doesNotMatch(summary, /correctIndex|"review"/, 'the results payload has no answer key either');
      const look = await page.evaluate(() => {
        const report = document.querySelector('.diagnostic-report');
        const size = (el) => parseFloat(getComputedStyle(el).fontSize);
        const tones = [...report.querySelectorAll('[data-tone]')].map((el) => [el.dataset.tone, getComputedStyle(el).backgroundColor]);
        return {
          h1: size(report.querySelector('h1')),
          h2: Math.max(...[...report.querySelectorAll('h2')].map(size)),
          tones,
          answerKey: Boolean(report.querySelector('[data-review-correct], .diagnostic-review-item, details')),
          review: report.querySelector('a[href="#diagnostico-revisao"]')?.textContent.trim(),
        };
      });
      assert.ok(look.h1 <= 30, `results title is ${look.h1} px`);
      assert.ok(look.h2 <= 17, `section titles are ${look.h2} px`);
      const shades = new Set(look.tones.map(([, colour]) => colour));
      assert.ok(shades.size >= 4, `distinct section shades: ${JSON.stringify(look.tones)}`);
      assert.equal(look.answerKey, false, 'no answer key on the results');
      assert.equal(look.review, 'Review your answers');
      await page.screenshot({ path: path.join(shots, `goal23-diagnostic-results-${theme}.png`), fullPage: true });

      await page.locator('a[href="#diagnostico-revisao"]').click();
      await page.waitForFunction(() => location.hash === '#diagnostico-revisao');
      await settle(page);
      assert.equal(await page.locator('#main h1').textContent(), 'Review your answers');
      assert.equal(await page.locator('.diagnostic-review-item').count(), 12);
      // Covers: ASM-08 (Goal 23 review): keyboard focus lands on the loaded heading, not the page body.
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'first-diagnostic-title', 'focus on the review heading');
      assert.match(await page.locator('.diagnostic-review-score').textContent(), /^\d+ of 12 correct$/);
      const first = page.locator('.diagnostic-review-item').first();
      assert.match(await first.locator('.diagnostic-answer-position').textContent(), /Question 1 of 12/);
      assert.match(await first.locator('.diagnostic-review-status').textContent(), /^(Correct|Incorrect)$/);
      assert.ok((await first.locator('[data-review-correct]').textContent()).length > 0, 'correct answer shown');
      assert.equal(await page.title(), 'Review your answers · BlockLab');
      await page.screenshot({ path: path.join(shots, `goal23-diagnostic-review-${theme}.png`), fullPage: true });

      await page.locator('.diagnostic-review-screen .learning-actions a').click();
      await page.waitForFunction(() => location.hash === '#primeiro-diagnostico');
      await page.waitForSelector('.diagnostic-report');
      await page.goBack();
      await page.waitForFunction(() => location.hash === '#diagnostico-revisao');
      await page.waitForSelector('.diagnostic-review-item');
      await page.goBack();
      await page.waitForSelector('.diagnostic-report');
      assert.equal(await page.locator('[data-diagnostic-start]').count(), 0, 'Back does not restart the diagnostic');
      assert.deepEqual(page.errors, []);
      await page.context().close();
    });
  }

  await journey('ASM-08', 'before finishing, and for another account, the review is not available', async () => {
    const other = await register('oth');
    const page = await openPage(browser, { hash: '#diagnostico-revisao', token: other.token });
    assert.equal(await page.locator('.diagnostic-review-item').count(), 0);
    assert.match(await page.locator('.diagnostic-review-screen').textContent(), /This review is not available/);
    await api('/api/assessments/first-diagnostic', { method: 'POST', headers: { Authorization: `Bearer ${other.token}` } });
    await page.reload();
    await settle(page);
    assert.equal(await page.locator('.diagnostic-review-item').count(), 0, 'in progress: still not available');
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  await journey('ASM-08', 'signed out, the review sends you to sign in; signing out on it clears it', async () => {
    const guest = await openPage(browser, { hash: '#diagnostico-revisao' });
    assert.match(guest.url(), /#entrar\?proximo=%23diagnostico-revisao$/);
    assert.equal(await guest.locator('.diagnostic-review-item').count(), 0);
    await guest.context().close();

    const page = await openPage(browser, { hash: '#diagnostico-revisao', token: owner.token });
    await page.waitForSelector('.diagnostic-review-item');
    await page.locator('#topbar-logout-btn').click();
    await page.waitForFunction(() => !document.querySelector('.diagnostic-review-item'));
    assert.equal(await page.evaluate(() => localStorage.getItem('bloco-lab-auth-token')), null);
    await page.context().close();
  });

  await journey('ASM-08', 'an older report keeps its original count (40) on the review', async () => {
    const legacy = await register('old');
    const state = await finishByApi(legacy.token);
    assert.equal(state.status, 'completed');
    try {
      const [command, ...prefix] = process.env.PSQL ? [process.env.PSQL] : ['docker', 'exec', 'blocolab-postgres', 'psql', '-U', 'blocolab', '-d', 'blocolab'];
      execFileSync(command, [...prefix, '-c',
        `update assessment_runs set total_questions = 40, candidate_pool_json = null where id = '${state.runId}'`], { timeout: 10_000 }); // with its engine down, docker never answers
    } catch {
      return 'skipped: docker not available';
    }
    const page = await openPage(browser, { hash: '#diagnostico-revisao', token: legacy.token });
    await page.waitForSelector('.diagnostic-review-item');
    assert.match(await page.locator('.diagnostic-answer-position').first().textContent(), /Question 1 of 40/);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  for (const nickname of accounts) {
    const login = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ nickname, password }) });
    const token = login.ok ? (await login.json()).token : null;
    if (token) {
      const response = await api('/api/account', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      console.log(`cleanup ${nickname}: ${response.status}`);
    }
  }
  await browser.close();
  const failed = results.filter((r) => r.status === 'failed');
  console.log(`\n${results.filter((r) => r.status === 'passed').length}/${results.length} journeys passed, ${results.filter((r) => r.status === 'skipped').length} skipped`);
  fs.writeFileSync(path.join(shots, 'goal23-diagnostic-results.json'), JSON.stringify(results, null, 2));
  process.exitCode = failed.length ? 1 : 0;
})();
