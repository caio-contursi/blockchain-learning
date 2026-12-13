// Goal 22 round 2 journeys: G1 steady menu on a language change, G2 menu clicks slide the page.
// Usage: node goal22-journeys.cjs [baseUrl]   (default http://localhost:8080)
// STATIC_ROOT=<repo root> serves that tree's front end over the running backend (see serve-worktree.cjs).
// ONLY=G1,G2 runs some sections. Screenshots go to src/test/e2e/target/e2e/goal22-*.png.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright-core');
const { serveWorktree } = require('./serve-worktree.cjs');

const base = process.argv[2] || 'http://localhost:8080';
const shots = path.join(__dirname, 'target', 'e2e');
fs.mkdirSync(shots, { recursive: true });
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const wants = (section) => !only || only.has(section);
const results = [];

async function journey(id, name, fn) {
  try {
    await fn();
    results.push({ id, name, status: 'passed' });
    console.log(`PASS ${id} ${name}`);
  } catch (error) {
    results.push({ id, name, status: 'failed', error: error.message });
    console.log(`FAIL ${id} ${name}\n  ${error.message.split('\n').join('\n  ')}`);
  }
}

async function openPage(browser, { width = 1280, height = 900, reducedMotion = 'no-preference', hash = '#inicio', lang = 'pt-BR', token = null } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (error) => page.errors.push(error.message));
  if (process.env.STATIC_ROOT) await serveWorktree(page, process.env.STATIC_ROOT);
  await page.addInitScript(([language, value]) => {
    if (sessionStorage.getItem('g22-seeded')) return;
    sessionStorage.setItem('g22-seeded', '1');
    localStorage.setItem('blocolab.language', language);
    localStorage.setItem('blocolab.labTutorial', 'skipped');
    if (value) localStorage.setItem('bloco-lab-auth-token', value);
  }, [lang, token]);
  await page.goto(`${base}/${hash}`);
  await settle(page);
  return page;
}

const settle = (page) => page.waitForFunction(() => document.querySelector('#main')?.getAttribute('aria-busy') !== 'true' && document.querySelector('#main h1'));

/** Rects of the menu items and the header controls, rounded to 0.01 px. */
const headerRects = (page) => page.evaluate(() => {
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 100) / 100);
  };
  return {
    items: [...document.querySelectorAll('#navigation .nav-item')].map(rect),
    navigation: rect(document.querySelector('#navigation')),
  };
});

const MENU_COLLAPSES_BELOW = 1280;

async function openMenuIfCollapsed(page, width) {
  if (width >= MENU_COLLAPSES_BELOW) return;
  if (await page.locator('#menu-toggle').getAttribute('aria-expanded') !== 'true') await page.locator('#menu-toggle').click();
  await page.locator('#navigation .nav-item').first().waitFor({ state: 'visible' });
}

async function switchLanguage(page, to) {
  await page.locator('#lang-toggle').click();
  await page.waitForFunction((lang) => document.documentElement.lang === lang
    && document.querySelector('#lang-toggle')?.getAttribute('aria-busy') !== 'true', to);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const password = 'Bl0ck!Lab-Goal22x';
  const nickname = `g22r2${Date.now().toString(36).slice(-6)}longnick`.slice(0, 20); // the longest nickname allowed
  const api = async (url, options = {}) => fetch(base + url, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) } });
  const tokenFor = async () => (await (await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ nickname, password }) })).json()).token;
  let token = null;
  const account = async () => {
    if (token) return token;
    const response = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ nickname, password, language: 'en' }) });
    assert.equal(response.status, 202, `register ${nickname}`);
    token = await tokenFor();
    // Finish the profile quiz so Assessments opens (otherwise its lock dialog covers the header).
    const auth = { Authorization: `Bearer ${token}` };
    let state = await (await api('/api/assessments/first-diagnostic', { method: 'POST', headers: auth })).json();
    for (let i = 0; state.question && i < 40; i += 1) {
      const answer = { questionId: state.question.id, selectedOption: 0, responseTimeMs: 4000, optionSwitches: 0 };
      state = await (await api('/api/assessments/first-diagnostic/answer', { method: 'POST', headers: auth, body: JSON.stringify(answer) })).json();
    }
    assert.equal(state.status, 'completed', 'profile quiz finished');
    return token;
  };

  // ---------------------------------------------------------------- G1. Steady menu
  if (wants('G1')) {
    for (const signedIn of [false, true]) {
      await journey('UX-01', `menu stays still when the language changes (${signedIn ? 'signed in' : 'signed out'})`, async () => {
        const failures = [];
        for (const width of [1024, 1280, 1440]) {
          for (const hash of ['#inicio', '#laboratorio', '#avaliacoes']) {
            for (const [from, to] of [['pt-BR', 'en'], ['en', 'pt-BR']]) {
              const page = await openPage(browser, { width, hash, lang: from, token: signedIn ? await account() : null });
              await openMenuIfCollapsed(page, width);
              const before = await headerRects(page);
              await switchLanguage(page, to);
              await openMenuIfCollapsed(page, width);
              const after = await headerRects(page);
              const label = `${width}px ${hash} ${from}->${to}`;
              if (before.items.length !== 3 || after.items.length !== 3) failures.push(`${label}: ${before.items.length}/${after.items.length} items`);
              before.items.forEach((rect, i) => {
                const moved = rect.map((v, k) => Math.abs(v - (after.items[i]?.[k] ?? Infinity)));
                if (Math.max(...moved) > 0.5) failures.push(`${label} item ${i + 1}: ${rect.join(',')} -> ${after.items[i]?.join(',')}`);
              });
              const text = await page.locator('#navigation .nav-item').first().innerText();
              if (!(to === 'en' ? /Home/ : /Início/).test(text)) failures.push(`${label}: first item reads "${text}"`);
              assert.deepEqual(page.errors, [], `${label} page errors`);
              await page.context().close();
            }
          }
        }
        assert.deepEqual(failures, []);
      });
    }

    await journey('UX-01', 'only the active label of each menu item and header button is read out', async () => {
      const page = await openPage(browser, { lang: 'en' });
      const names = await page.evaluate(() => [...document.querySelectorAll('#navigation .nav-item, #topbar-login-btn')]
        .map((el) => el.innerText.trim()));
      assert.deepEqual(names, ['Home', 'Laboratory', 'Assessments', 'Sign in']);
      const hidden = await page.evaluate(() => [...document.querySelectorAll('.steady-label-alt')]
        .every((el) => el.getAttribute('aria-hidden') === 'true' && getComputedStyle(el).visibility === 'hidden'));
      assert.ok(hidden, 'every inactive label is aria-hidden and invisible');
      const snapshot = await page.locator('#site-header').ariaSnapshot();
      for (const word of ['Início', 'Laboratório', 'Avaliações', 'Entrar']) assert.ok(!snapshot.includes(word), `${word} not exposed: ${snapshot}`);
      await page.context().close();
    });

    await journey('UX-01', 'menu at the same x at 1280 px in pt-BR and en, signed out and signed in (screenshots)', async () => {
      const xs = [];
      for (const signedIn of [false, true]) {
        const pair = [];
        for (const lang of ['pt-BR', 'en']) {
          const page = await openPage(browser, { width: 1280, lang, token: signedIn ? await account() : null });
          const x = (await headerRects(page)).items[0][0];
          xs.push({ state: `${signedIn ? 'signed-in' : 'signed-out'} ${lang}`, x });
          pair.push(x);
          await page.screenshot({ path: path.join(shots, `goal22-r2-header-${signedIn ? 'signed-in' : 'signed-out'}-${lang}-1280.png`), clip: { x: 0, y: 0, width: 1280, height: 90 } });
          await page.context().close();
        }
        assert.ok(Math.abs(pair[0] - pair[1]) <= 0.5, `${signedIn ? 'signed in' : 'signed out'}: pt-BR ${pair[0]} vs en ${pair[1]}`);
      }
      // Signed in, the controls are wider than the right-hand column at 1280 px, so the menu sits further left than
      // signed out (G1: "the menu stays still unless the controls no longer fit"). Logged for the report.
      console.log(`  menu x: ${xs.map(({ state, x }) => `${state} ${x}`).join(' | ')}`);
    });
  }

  if (token) {
    const response = await api('/api/account', { method: 'DELETE', headers: { Authorization: `Bearer ${await tokenFor()}` } });
    console.log(`cleanup ${nickname}: ${response.status}`);
  }
  await browser.close();
  const failed = results.filter((r) => r.status === 'failed');
  console.log(`\n${results.length - failed.length}/${results.length} journeys passed`);
  fs.writeFileSync(path.join(shots, 'goal22-journeys-results.json'), JSON.stringify(results, null, 2));
  process.exitCode = failed.length ? 1 : 0;
})();
