// Goal 22 screenshots that goal22-cleanup.cjs does not take: sign-in page, header signed out and in (375 px),
// one simulator and Assessments (the first-visit Lab tutorial and tour are marked seen, for clean shots), in pt-BR and en at 375 and 1280 px.
// Usage: node goal22-shots.cjs [baseUrl]   (default http://localhost:8080). Shots go to src/test/e2e/target/e2e/goal22-*.png.
// Creates one throwaway account, finishes its profile quiz through the API, and deletes the account at the end.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright-core');
const { serveWorktree } = require('./serve-worktree.cjs');

const base = process.argv[2] || 'http://localhost:8080';
const shots = path.join(__dirname, 'target', 'e2e');
fs.mkdirSync(shots, { recursive: true });

const settle = (page) => page.waitForFunction(() => document.querySelector('#main')?.getAttribute('aria-busy') !== 'true' && document.querySelector('#main h1'));

async function openPage(browser, { width, hash, lang, token = null }) {
  const context = await browser.newContext({ viewport: { width, height: width === 375 ? 812 : 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  if (process.env.STATIC_ROOT) await serveWorktree(page, process.env.STATIC_ROOT);
  await page.addInitScript(([language, value]) => {
    if (sessionStorage.getItem('g22-seeded')) return;
    sessionStorage.setItem('g22-seeded', '1');
    localStorage.setItem('blocolab.language', language);
    localStorage.setItem('blocolab.labTutorial', 'skipped');
    localStorage.setItem('blocolab.tour.lab-hash', 'seen');
    if (value) localStorage.setItem('bloco-lab-auth-token', value);
  }, [lang, token]);
  await page.goto(`${base}/${hash}`);
  await settle(page);
  await page.waitForTimeout(300);
  return page;
}

(async () => {
  const api = async (url, options = {}) => fetch(base + url, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) } });
  const password = 'Bl0ck!Lab-Goal22x';
  const nickname = `g22shot${Date.now().toString(36).slice(-6)}`;
  const register = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ nickname, password, language: 'en' }) });
  assert.equal(register.status, 202, 'register');
  const token = (await (await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ nickname, password }) })).json()).token;
  const auth = { Authorization: `Bearer ${token}` };
  let state = await (await api('/api/assessments/first-diagnostic', { method: 'POST', headers: auth })).json();
  for (let i = 0; state.question && i < 40; i += 1) {
    const answer = { questionId: state.question.id, selectedOption: 0, responseTimeMs: 4000, optionSwitches: 0 };
    const response = await api('/api/assessments/first-diagnostic/answer', { method: 'POST', headers: auth, body: JSON.stringify(answer) });
    assert.equal(response.status, 200, `answer ${i}`);
    state = await response.json();
  }
  console.log(`profile quiz: ${state.status} (${state.answeredCount}/${state.totalQuestions})`);

  const browser = await chromium.launch({ channel: 'chrome' });
  const taken = [];
  const shot = async (page, name, options = {}) => {
    const file = path.join(shots, `goal22-${name}.png`);
    await page.screenshot({ path: file, ...options });
    taken.push(path.basename(file));
  };
  try {
    for (const lang of ['pt-BR', 'en']) {
      for (const width of [375, 1280]) {
        const top = { clip: { x: 0, y: 0, width, height: width === 375 ? 72 : 90 } };
        let page = await openPage(browser, { width, lang, hash: '#inicio' });
        await shot(page, `header-signed-out-${lang}-${width}`, top);
        await page.context().close();

        page = await openPage(browser, { width, lang, hash: '#entrar' });
        await shot(page, `sign-in-${lang}-${width}`, { fullPage: true });
        await page.context().close();

        page = await openPage(browser, { width, lang, hash: '#lab-hash' });
        await shot(page, `simulator-hash-${lang}-${width}`);
        await page.context().close();

        page = await openPage(browser, { width, lang, hash: '#avaliacoes', token });
        assert.equal(await page.evaluate(() => location.hash), '#avaliacoes', 'Assessments opens for a learner who finished the profile quiz');
        if (width === 375) await shot(page, `header-signed-in-${lang}-375`, top);
        await shot(page, `assessments-${lang}-${width}`);
        await page.context().close();
      }
    }
    console.log(`PASS ${taken.length} screenshots: ${taken.join(', ')}`);
  } finally {
    await browser.close();
    const removed = await api('/api/account', { method: 'DELETE', headers: auth });
    console.log(`account ${nickname} delete: ${removed.status}`);
  }
})().catch((error) => { console.error(`FAIL ${error.message}`); process.exitCode = 1; });
