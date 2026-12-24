// Goal 18 (BIZ-02, ACC-01, PLT-05, PLT-06): Home offers "Retake my profile quiz" and the Continue card
// only to a signed-in learner with that progress. Runs against the app on :8080 in pt-BR and English.
require('node:fs').mkdirSync('target/e2e', { recursive: true });
const assert = require('node:assert/strict');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { chromium } = require(path.join(__dirname, 'node_modules', 'playwright-core'));

const { serveWorktree } = require('./serve-worktree.cjs');
const base = 'http://localhost:8080';
const PROGRESS_KEY = 'blocolab.progress.v1';
const TOKEN_KEY = 'bloco-lab-auth-token';
const password = 'F0rte!Pass-2026';
const profile = { level: 'beginner', goal: 'curious', time: '15', style: null };
const labels = {
  en: { take: 'Take my profile quiz', retake: 'Retake my profile quiz' },
  'pt-BR': { take: null, retake: null },
};

async function account() {
  const nickname = `g18_${randomUUID().slice(0, 8)}`;
  const register = await fetch(base + '/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname, password }),
  });
  assert.ok(register.ok, `register ${register.status}`);
  const login = await fetch(base + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname, password }),
  });
  assert.equal(login.status, 200);
  return { nickname, token: (await login.json()).token };
}

async function homeState(browser, locale, { token = null, progress = null }) {
  const context = await browser.newContext({ locale, viewport: { width: 1280, height: 900 } });
  await context.addInitScript(([key, value, tokenKey, tokenValue]) => {
    if (sessionStorage.getItem('g18-seeded')) return;
    sessionStorage.setItem('g18-seeded', '1');
    if (value) localStorage.setItem(key, value);
    if (tokenValue) localStorage.setItem(tokenKey, tokenValue);
  }, [PROGRESS_KEY, progress && JSON.stringify(progress), TOKEN_KEY, token]);
  const page = await context.newPage();
  if (process.env.STATIC_ROOT) await serveWorktree(page, process.env.STATIC_ROOT); // test a worktree's front end
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base + '/#inicio');
  const action = page.locator('.home-hero-quiz'); // Goal 21: the profile quiz is the hero's second action
  await action.waitFor({ state: 'visible' });
  if (token) await page.waitForFunction(() => document.body.innerText.length > 0 && !document.querySelector('[data-auth-pending]'));
  await page.waitForTimeout(800);
  const label = (await action.innerText()).trim();
  const continueSection = page.locator('#home-continue');
  const continueVisible = await continueSection.isVisible();
  // PLT-06: a hidden Continue card has no focusable control; a visible one has a named link.
  const focusableInContinue = await page.evaluate(() => [...document.querySelectorAll('#home-continue a[href], #home-continue button')]
    .filter((el) => el.checkVisibility()).map((el) => el.innerText.trim()));
  const href = await action.getAttribute('href');
  return { context, page, label, continueVisible, focusableInContinue, href, errors };
}

async function check(browser, locale, name, setup, expected) {
  const state = await homeState(browser, locale, setup);
  try {
    const want = expected.retake ? labels[locale].retake : labels[locale].take;
    if (want) assert.equal(state.label, want, `${locale} ${name}: hero label`);
    else labels[locale][expected.retake ? 'retake' : 'take'] = state.label;
    assert.equal(state.href, '#comecar', `${locale} ${name}: quiz link`);
    assert.equal(state.continueVisible, expected.continue, `${locale} ${name}: Continue card`);
    if (expected.continue) assert.ok(state.focusableInContinue.length > 0 && state.focusableInContinue.every(Boolean), `${locale} ${name}: named Continue link`);
    else assert.deepEqual(state.focusableInContinue, [], `${locale} ${name}: nothing focusable in hidden Continue`);
    assert.deepEqual(state.errors, [], `${locale} ${name}: page errors`);
    console.log(`${locale} ${name}: "${state.label}", Continue ${state.continueVisible ? 'shown (' + state.focusableInContinue.join(' | ') + ')' : 'hidden'}`);
    return state;
  } finally {
    if (!expected.keepOpen) await state.context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const accounts = [];
  try {
    for (const locale of ['pt-BR', 'en']) {
      const guestBoth = { onboarding: profile, lessons: { 'lesson-1': 'started' } };
      await check(browser, locale, 'BIZ-02 guest with saved profile and lesson', { progress: guestBoth }, { retake: false, continue: false });
      await check(browser, locale, 'ACC-01 new guest', {}, { retake: false, continue: false });

      const empty = await account(); accounts.push(empty);
      await check(browser, locale, 'BIZ-02 signed in, empty account', { token: empty.token }, { retake: false, continue: false });

      const profileOnly = await account(); accounts.push(profileOnly);
      await check(browser, locale, 'BIZ-02 signed in, profile only', { token: profileOnly.token, progress: { onboarding: profile, lessons: {} } }, { retake: true, continue: false });

      const learning = await account(); accounts.push(learning);
      await check(browser, locale, 'BIZ-02 signed in, learning only (Goal 23: no Continue)', { token: learning.token, progress: { onboarding: null, lessons: { 'lesson-1': 'started' } } }, { retake: false, continue: false });

      const both = await account(); accounts.push(both);
      const signedIn = await check(browser, locale, 'BIZ-02 signed in, both', { token: both.token, progress: guestBoth }, { retake: true, continue: false, keepOpen: true });
      // Sign out in the same browser: both actions disappear.
      await signedIn.page.evaluate((key) => localStorage.removeItem(key), TOKEN_KEY);
      await signedIn.page.reload();
      await signedIn.page.locator('.home-hero-quiz').waitFor({ state: 'visible' });
      await signedIn.page.waitForTimeout(800);
      assert.equal((await signedIn.page.locator('.home-hero-quiz').innerText()).trim(), labels[locale].take, `${locale} sign-out: hero label`);
      assert.equal(await signedIn.page.locator('#home-continue').isVisible(), false, `${locale} sign-out: Continue hidden`);
      await signedIn.page.screenshot({ path: `target/e2e/goal18-${locale}-signed-out.png` });
      await signedIn.context.close();
      console.log(`${locale} BIZ-02 after sign-out: "${labels[locale].take}", Continue hidden`);
    }
    assert.notEqual(labels['pt-BR'].take, labels.en.take, 'PLT-05: the two languages use different labels');
    console.log('Goal 18 Home actions smoke passed');
  } finally {
    for (const { token } of accounts) {
      const deletion = await fetch(base + '/api/account', { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
      if (!deletion.ok) console.error('could not delete a synthetic learner', deletion.status);
    }
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exit(1); });
