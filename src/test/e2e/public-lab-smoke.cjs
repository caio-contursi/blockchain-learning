// Goal 19 (ACC-02, ACC-03, ACC-04, ACC-09, PLT-05, PLT-06, PLT-07): a guest and a signed-in learner who has not
// taken the first diagnostic use Lesson 1 and the six simulators on :8080, in pt-BR and English.
// Uses one synthetic account for both languages (TST-01) and deletes it at the end. Run the PLT-07 burst last:
// it spends this address's mining budget for a minute.
require('node:fs').mkdirSync('target/e2e', { recursive: true });
const assert = require('node:assert/strict');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { chromium } = require(path.join(__dirname, 'node_modules', 'playwright-core'));

const base = 'http://localhost:8080';
const TOKEN_KEY = 'bloco-lab-auth-token';
const PROGRESS_KEY = 'blocolab.progress.v1';
const password = 'F0rte!Pass-2026';
const CLASS_ROUTES = ['aula-1', 'lab-hash', 'lab-block', 'lab-chain', 'lab-distributed', 'lab-tokens', 'lab-coinbase'];
const ALIASES = { hash: 'lab-hash', block: 'lab-block', chain: 'lab-chain' };
const json = { 'Content-Type': 'application/json' };

async function account() {
  const nickname = `g19_${randomUUID().slice(0, 8)}`;
  const register = await fetch(base + '/api/auth/register', { method: 'POST', headers: json, body: JSON.stringify({ nickname, password }) });
  assert.ok(register.ok, `register ${register.status}`);
  const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ nickname, password }) });
  assert.equal(login.status, 200);
  return { nickname, token: (await login.json()).token };
}

async function open(browser, locale, token) {
  const context = await browser.newContext({ locale, viewport: { width: 1280, height: 900 } });
  if (token) {
    await context.addInitScript(([key, value]) => {
      if (!sessionStorage.getItem('g19-seeded')) {
        sessionStorage.setItem('g19-seeded', '1');
        localStorage.setItem(key, value);
      }
    }, [TOKEN_KEY, token]);
  }
  const page = await context.newPage();
  const log = { errors: [], gated: [], rea: [] };
  page.on('pageerror', (error) => log.errors.push(error.message));
  page.on('request', (request) => {
    const url = new URL(request.url()).pathname;
    if (url.startsWith('/api/lab-classes') || url.includes('/lab-missions/')) log.gated.push(url);
  });
  page.on('response', (response) => {
    const url = new URL(response.url()).pathname;
    if (url.startsWith('/api/rea/')) log.rea.push({ url, method: response.request().method(), status: response.status() });
  });
  return { context, page, log };
}

async function go(page, hash) {
  await page.goto(`${base}/#${hash}`);
  await page.waitForFunction(() => document.querySelector('#main')?.children.length > 0);
  await page.waitForTimeout(500);
}

// A first visit opens the guided tour as a modal dialog; close it the way a visitor would.
async function closeTour(page) {
  for (let i = 0; i < 3 && await page.locator('dialog[open]').count(); i++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }
}

async function noWall(page, where) {
  assert.equal(await page.locator('#wall-login').count(), 0, `${where}: sign-in wall`);
  assert.equal(await page.locator('dialog.diagnostic-lock-dialog[open]').count(), 0, `${where}: diagnostic lock`);
}

/** ACC-02/ACC-03: open the class, wait for its simulator, edit its first field and see a 200 from /api/rea. */
async function useWorkstation(state, route, where) {
  const { page, log } = state;
  await go(page, route);
  await noWall(page, where);
  // Edit the first text field; Tokens and Coinbase have none, so there the first block's nonce is edited.
  await page.locator('#lab-mount .lab-field').first().waitFor({ state: 'visible', timeout: 15000 });
  const text = page.locator('#lab-mount textarea.lab-field, #lab-mount input.lab-field:not([type=number])');
  const field = (await text.count()) ? text.first() : page.locator('#lab-mount input.lab-field[type=number]').first();
  const before = log.rea.length;
  await page.waitForTimeout(600);
  await closeTour(page);
  const value = await field.inputValue();
  await field.fill((await field.getAttribute('type')) === 'number' ? String(Number(value || 0) + 1) : `${value}x`);
  await page.waitForTimeout(900);
  const posts = log.rea.slice(before).filter(({ method }) => method === 'POST');
  assert.ok(posts.length > 0, `${where}: the edit reached the simulator API`);
  assert.ok(posts.every(({ status }) => status === 200), `${where}: simulator answered ${posts.map((p) => p.status)}`);
  return posts[0].url;
}

/** ACC-02, PLT-06: the Finish bar (Goal 22) shows one invitation, reachable by Tab, described by the invitation text. */
async function finishInvitation(state, route, kind, where) {
  const { page } = state;
  await go(page, `${route}?step=finish`);
  const finish = page.locator('[data-class-finish]');
  const action = page.locator(kind === 'signin' ? '[data-class-signin]' : '[data-class-diagnostic]');
  const other = page.locator(kind === 'signin' ? '[data-class-diagnostic]' : '[data-class-signin]');
  await action.waitFor({ state: 'visible' });
  assert.equal(await finish.isVisible(), false, `${where}: Finish class hidden`);
  assert.equal(await other.isVisible(), false, `${where}: only one invitation`);
  const invitation = (await page.locator('#class-finish-instruction').innerText()).trim();
  const label = (await action.innerText()).trim();
  assert.ok(invitation.length > 20 && label.length > 3, `${where}: invitation text`);
  if (kind === 'diagnostic') assert.equal(await action.getAttribute('href'), '#diagnostico', `${where}: diagnostic link`);
  // Goal 22: the bar sits after the whole simulator, and ?step=finish focuses it; Tab on from there.
  await page.locator('[data-class-finish-bar]').focus();
  let reached = false;
  for (let i = 0; i < 40 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await action.evaluate((el) => el === document.activeElement);
  }
  assert.ok(reached, `${where}: invitation reachable by keyboard`);
  const description = await action.evaluate((el) => document.getElementById(el.getAttribute('aria-describedby'))?.innerText.trim());
  assert.equal(description, invitation, `${where}: invitation announced with the control`);
  return { invitation, label };
}

async function lockedAssessments(state, signedIn, where) {
  const { page } = state;
  for (const hash of ['avaliacoes', 'avaliacao', 'diagnostico-adaptativo']) {
    await go(page, hash);
    if (signedIn) {
      await page.locator('dialog.diagnostic-lock-dialog[open]').waitFor({ timeout: 5000 });
    } else {
      // Goal 21 (UX-07): a guest is sent to the full-page sign-in with a safe return route.
      await page.locator('#signin-form').waitFor({ timeout: 5000 });
      assert.ok((await page.evaluate(() => location.hash)).startsWith('#entrar?proximo='), `${where} #${hash}: redirected to #entrar`);
    }
    await page.keyboard.press('Escape');
  }
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const learner = await account();
  const results = [];
  const texts = {};
  try {
    // API rules next to the public Lab (ACC-03).
    assert.equal((await fetch(base + '/api/rea/chain/default')).status, 200, 'public simulator default');
    assert.equal((await fetch(base + '/api/lab-classes/completed')).status, 401, 'class completion signed out');
    assert.equal((await fetch(base + '/api/account')).status, 401, 'account signed out');
    const auth = { Authorization: 'Bearer ' + learner.token };
    const gated = await fetch(base + '/api/lab-classes/completed', { headers: auth });
    assert.equal(gated.status, 403, 'class completion before the diagnostic');
    assert.equal((await gated.json()).code, 'FIRST_DIAGNOSTIC_REQUIRED');
    assert.equal((await fetch(base + '/api/class-tests', { headers: auth })).status, 403, 'class tests before the diagnostic');
    assert.equal((await fetch(base + '/api/progress', { headers: auth })).status, 200, 'progress before the diagnostic (ACC-09)');
    results.push('API: /api/rea public; lab-classes 401/403 FIRST_DIAGNOSTIC_REQUIRED; class-tests 403; progress 200 before the diagnostic');

    for (const locale of ['pt-BR', 'en']) {
      texts[locale] = {};
      // Guest.
      const guest = await open(browser, locale, null);
      await go(guest.page, 'laboratorio');
      await noWall(guest.page, `${locale} guest #laboratorio`);
      assert.equal(await guest.page.locator('.lab-home-card').count(), 7, `${locale} guest: Lab index lists Lesson 1 and six workstations`);
      for (const route of CLASS_ROUTES) {
        const call = await useWorkstation(guest, route, `${locale} guest #${route}`);
        results.push(`${locale} guest #${route}: edit -> ${call} 200`);
      }
      for (const [alias, target] of Object.entries(ALIASES)) {
        await go(guest.page, alias);
        await noWall(guest.page, `${locale} guest #${alias}`);
        await guest.page.locator('#lab-mount .lab-field').first().waitFor({ timeout: 15000 });
        results.push(`${locale} guest #${alias}: opens ${target}`);
      }
      // ACC-04: the guest's work is in the browser and survives a reload of the Lab index.
      const saved = await guest.page.evaluate((key) => JSON.parse(localStorage.getItem(key)), PROGRESS_KEY);
      assert.ok(saved?.lessons?.['lesson-1'] && saved.lessons['lab-hash'], `${locale} guest progress saved`);
      await go(guest.page, 'laboratorio');
      await guest.page.reload();
      await guest.page.locator('[data-lab-progress="lab-hash"]').waitFor();
      const badge = await guest.page.locator('[data-lab-progress="lab-hash"]').getAttribute('data-status');
      assert.equal(badge, 'started', `${locale} guest: Hash badge after reload`);
      results.push(`${locale} ACC-04 guest progress after reload: lesson-1 ${saved.lessons['lesson-1']}, lab-hash badge ${badge}`);

      texts[locale].signin = await finishInvitation(guest, 'aula-1', 'signin', `${locale} guest finish`);
      await guest.page.locator('[data-class-signin]').press('Enter');
      // Goal 21 (UX-07): Finish opens the full-page sign-in, which returns to the class.
      await guest.page.locator('#signin-form').waitFor({ timeout: 5000 });
      assert.ok((await guest.page.evaluate(() => location.hash)).startsWith('#entrar?proximo='), `${locale} guest finish: #entrar`);
      await guest.page.screenshot({ path: `target/e2e/goal19-${locale}-guest-signin-invitation.png` });
      await finishInvitation(guest, 'lab-coinbase', 'signin', `${locale} guest finish coinbase`);
      await lockedAssessments(guest, false, `${locale} guest`);
      assert.deepEqual(guest.log.gated, [], `${locale} guest: no class-completion or mission requests`);
      assert.deepEqual(guest.log.errors, [], `${locale} guest: page errors`);
      results.push(`${locale} guest Finish: "${texts[locale].signin.label}" opens sign-in; Assessments behind sign-in; 0 gated requests`);
      await guest.context.close();

      // Signed in, before the first diagnostic.
      const early = await open(browser, locale, learner.token);
      for (const route of ['aula-1', 'lab-hash', 'lab-tokens']) {
        const call = await useWorkstation(early, route, `${locale} pre-diagnostic #${route}`);
        results.push(`${locale} pre-diagnostic #${route}: edit -> ${call} 200`);
      }
      texts[locale].diagnostic = await finishInvitation(early, 'lab-hash', 'diagnostic', `${locale} pre-diagnostic finish`);
      await early.page.screenshot({ path: `target/e2e/goal19-${locale}-diagnostic-invitation.png` });
      await lockedAssessments(early, true, `${locale} pre-diagnostic`);
      assert.deepEqual(early.log.gated, [], `${locale} pre-diagnostic: no class-completion or mission requests`);
      assert.deepEqual(early.log.errors, [], `${locale} pre-diagnostic: page errors`);
      results.push(`${locale} pre-diagnostic Finish: "${texts[locale].diagnostic.label}" -> #diagnostico; Assessments locked; 0 gated requests`);
      await early.context.close();
    }

    // ACC-09: the account saved the Lab work before taking the diagnostic.
    const stored = await (await fetch(base + '/api/progress', { headers: { Authorization: 'Bearer ' + learner.token } })).json();
    assert.ok(stored.lessons['lab-hash'] && stored.lessons['lab-tokens'], 'pre-diagnostic Lab work saved to the account');
    results.push(`ACC-09 account progress before the diagnostic: ${Object.keys(stored.lessons).join(', ')}`);

    // PLT-05: the invitations differ by language.
    assert.notEqual(texts['pt-BR'].signin.label, texts.en.signin.label);
    assert.notEqual(texts['pt-BR'].diagnostic.label, texts.en.diagnostic.label);
    results.push(`PLT-05 labels: pt-BR "${texts['pt-BR'].signin.label}" / "${texts['pt-BR'].diagnostic.label}"; en "${texts.en.signin.label}" / "${texts.en.diagnostic.label}"`);

    // PLT-07: an oversized body gets 400; a mining burst gets 429 and the Lab says to wait.
    const tooMany = Array.from({ length: 13 }, (_, i) => ({ blockNumber: i + 1, nonce: 0, previousHash: '0', data: 'x' }));
    const oversized = await fetch(base + '/api/rea/chain/mine', { method: 'POST', headers: json, body: JSON.stringify({ blocks: tooMany, targetIndex: 0, cascade: true, difficulty: 4 }) });
    assert.equal(oversized.status, 400, 'oversized chain body');
    let limited = null;
    for (let i = 0; i < 45 && !limited; i++) {
      const mine = await fetch(base + '/api/rea/block/mine', { method: 'POST', headers: json, body: JSON.stringify({ blockNumber: 1, data: 'burst', difficulty: 1 }) });
      if (mine.status === 429) limited = { after: i, retry: mine.headers.get('retry-after') };
      else assert.equal(mine.status, 200);
    }
    assert.ok(limited, 'mining burst reaches 429');
    assert.equal((await fetch(base + '/api/rea/hash', { method: 'POST', headers: json, body: JSON.stringify({ text: 'still fine' }) })).status, 200, 'hashing keeps its own budget');
    const message = {};
    for (const locale of ['pt-BR', 'en']) {
      const state = await open(browser, locale, null);
      await go(state.page, 'lab-block');
      await state.page.locator('#rea-block-mine-btn').waitFor();
      await state.page.waitForTimeout(600);
      await closeTour(state.page);
      await state.page.locator('#rea-block-mine-btn').click();
      await state.page.waitForFunction(() => document.querySelector('[data-class-status]')?.textContent.trim().length > 0, null, { timeout: 10000 });
      message[locale] = (await state.page.locator('[data-class-status]').innerText()).trim();
      await state.page.screenshot({ path: `target/e2e/goal19-${locale}-rate-limited.png` });
      await state.context.close();
    }
    assert.notEqual(message['pt-BR'], message.en);
    results.push(`PLT-07: 13 blocks -> 400; mining 429 after ${limited.after} calls (Retry-After ${limited.retry}); hash still 200; Lab says pt-BR "${message['pt-BR']}" / en "${message.en}"`);

    console.log(results.join('\n'));
    console.log('Goal 19 public Lab smoke passed');
  } finally {
    const deletion = await fetch(base + '/api/account', { method: 'DELETE', headers: { Authorization: 'Bearer ' + learner.token } });
    if (!deletion.ok) console.error('could not delete the synthetic learner', deletion.status);
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exit(1); });
