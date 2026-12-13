// Goal 21 journeys that cross module boundaries (NAV + MOV + LAY + AUTH): UX-01 (signed-in header) to UX-10.
// Usage: node goal21-journeys.cjs [baseUrl]   (default http://localhost:8080)
// STATIC_ROOT=<repo root> serves that tree's front end over the running backend (see serve-worktree.cjs).
// Screenshots go to src/test/e2e/target/e2e/goal21-journey-*.png.
const assert = require('node:assert/strict');
const path = require('node:path');
const staticDir = path.join(process.env.STATIC_ROOT ?? path.join(__dirname, '..', '..', '..'), 'src', 'main', 'resources', 'static');
const fs = require('node:fs');
const { chromium } = require('playwright-core');
const { serveWorktree } = require('./serve-worktree.cjs');

const base = process.argv[2] || 'http://localhost:8080';
const shots = path.join(__dirname, 'target', 'e2e');
fs.mkdirSync(shots, { recursive: true });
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

async function openPage(browser, { width = 1280, height = 900, reducedMotion = 'no-preference', hash = '#inicio' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (error) => page.errors.push(error.message));
  if (process.env.STATIC_ROOT) await serveWorktree(page, process.env.STATIC_ROOT);
  await page.addInitScript(() => {
    window.__nav = [];
    window.addEventListener('blocklab:navigation', ({ detail }) => window.__nav.push(`${detail.phase}(${detail.id}) ${detail.to}`));
  });
  await page.goto(`${base}/${hash}`);
  await page.waitForFunction(() => document.querySelector('#main')?.getAttribute('aria-busy') !== 'true' && document.querySelector('#main h1'));
  return page;
}

const state = (page) => page.evaluate(() => ({
  hash: location.hash,
  vista: document.querySelector('.janela')?.dataset.vista,
  introInert: document.querySelector('.painel[data-vista="inicio"]')?.inert,
  exploreInert: document.querySelector('.painel[data-vista="explorar"]')?.inert,
  focus: document.activeElement?.id || document.activeElement?.tagName,
  history: history.length,
  current: document.querySelector('#navigation [aria-current="page"]')?.getAttribute('href'),
}));

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });

  await journey('UX-02', 'mobile menu: keyboard, Escape, section landing below the header, resize unlocks', async () => {
    const page = await openPage(browser, { width: 375, height: 760 });
    const toggle = page.locator('#menu-toggle');
    await toggle.focus();
    await page.keyboard.press('Enter');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(await toggle.getAttribute('aria-controls'), 'header-body');
    await page.keyboard.press('Escape');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'menu-toggle', 'Escape returns focus to the button');
    await page.keyboard.press('Enter');
    await page.locator('#navigation a[href="#laboratorio"]').click();
    await page.waitForFunction(() => document.querySelector('.janela')?.dataset.vista === 'explorar');
    await page.waitForTimeout(900);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false', 'picking an item closes the menu');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'section-title', 'focus moves to the destination heading');
    await page.keyboard.press('Shift+Tab');
    await toggle.click();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false', 'widening closes the menu');
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('menu-open')), false, 'scroll unlocked');
    await page.setViewportSize({ width: 375, height: 760 });
    await page.goto(`${base}/#inicio?secao=como-funciona`);
    await page.waitForTimeout(2200); // 780 ms slide back to Home, then the 700 ms scroll
    const landing = await page.evaluate(() => {
      const header = document.querySelector('#site-header').getBoundingClientRect().bottom;
      const top = document.getElementById('como-funciona').getBoundingClientRect().top;
      const maxScroll = document.scrollingElement.scrollHeight - innerHeight;
      return { header, top, atBottom: scrollY >= maxScroll - 1 };
    });
    assert.ok(landing.top >= landing.header - 1, `section heading is not under the header (${JSON.stringify(landing)})`);
    assert.ok(landing.top <= landing.header + 40 || landing.atBottom, `section lands just below the header (${JSON.stringify(landing)})`);
    await page.screenshot({ path: path.join(shots, 'goal21-journey-ux02-mobile.png') });
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  await journey('UX-03', 'Laboratory panel: direct link, reload, Back/Forward, one entry per choice, inactive panel out of Tab order', async () => {
    const page = await openPage(browser, { hash: '#laboratorio' });
    let s = await state(page);
    assert.equal(s.vista, 'explorar');
    assert.equal(s.introInert, true);
    assert.equal(s.current, '#laboratorio');
    await page.reload();
    await page.waitForSelector('.janela');
    s = await state(page);
    assert.equal(s.vista, 'explorar', 'reload keeps the panel');
    const before = s.history;
    await page.locator('#navigation a[href="#inicio"]').click();
    await page.waitForFunction(() => document.querySelector('.janela').dataset.vista === 'inicio');
    await page.waitForTimeout(900);
    s = await state(page);
    assert.equal(s.history, before + 1, 'one history entry per choice');
    assert.equal(s.exploreInert, true);
    assert.equal(s.focus, 'home-title');
    const tabbable = await page.evaluate(() => [...document.querySelectorAll('.painel[data-vista="explorar"] a, .painel[data-vista="explorar"] button')]
      .some((el) => { el.focus(); return document.activeElement === el; }));
    assert.equal(tabbable, false, 'the inactive panel cannot take focus');
    await page.goBack();
    await page.waitForFunction(() => document.querySelector('.janela').dataset.vista === 'explorar');
    s = await state(page);
    assert.equal(s.history, before + 1, 'Back adds no entry');
    assert.equal(s.current, '#laboratorio');
    await page.goForward();
    await page.waitForFunction(() => document.querySelector('.janela').dataset.vista === 'inicio');
    await page.waitForTimeout(900);
    const heights = await page.evaluate(() => ({ janela: document.querySelector('.janela').offsetHeight,
      intro: document.querySelector('.painel[data-vista="inicio"]').offsetHeight, minHeight: document.querySelector('.janela').style.minHeight }));
    assert.equal(heights.minHeight, '', 'the reserved height is released after the slide');
    assert.ok(Math.abs(heights.janela - heights.intro) < 2, `the window follows the active panel height (${JSON.stringify(heights)})`);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  await journey('UX-04', 'A → B → C: only C completes, the indicator clears, the screen is C', async () => {
    const page = await openPage(browser);
    await page.evaluate(() => { window.__nav.length = 0; });
    // B (#avaliacoes) and C (#lab-hash) are set in the same task, so B's render is superseded by C's.
    await page.evaluate(() => { location.hash = '#privacidade'; });
    await page.evaluate(() => { location.hash = '#avaliacoes'; location.hash = '#lab-hash'; });
    await page.waitForFunction(() => window.__nav.some((line) => line.startsWith('complete') && line.endsWith('#lab-hash')));
    await page.waitForTimeout(400);
    const events = await page.evaluate(() => window.__nav);
    const completes = events.filter((line) => line.startsWith('complete'));
    assert.ok(completes.at(-1).endsWith('#lab-hash'), events.join(', '));
    assert.equal(await page.locator('.motion-overlay.is-visible').count(), 0, 'no indicator left behind');
    assert.equal(await page.evaluate(() => location.hash), '#lab-hash');
    assert.match(await page.locator('main h1').first().textContent(), /SHA-256/);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  // Goal 22 changed UX-05/UX-06: no carousel controls; the six images are the hero's decorative background.
  const activeSlide = (page) => page.evaluate(() => [...document.querySelectorAll('.hero-bg-slide')].findIndex((img) => img.classList.contains('is-active')));

  await journey('UX-05', 'reduced motion: instant panel switch, one still hero image that never rotates', async () => {
    const page = await openPage(browser, { reducedMotion: 'reduce' });
    assert.equal(await page.locator('.hero-bg-slide').count(), 1, 'one still image');
    assert.equal(await activeSlide(page), 0);
    await page.waitForTimeout(5600);
    assert.equal(await activeSlide(page), 0, 'never rotates');
    await page.locator('.home-hero-action').click();
    await page.waitForFunction(() => document.querySelector('.janela').dataset.vista === 'explorar');
    const transform = await page.evaluate(() => getComputedStyle(document.querySelector('.trilho')).transitionDuration);
    assert.match(transform, /^0s/, `no track transition (${transform})`);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'section-title');
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  await journey('UX-05', 'the hero background holds on hover and on focus inside the hero, and rotates again after', async () => {
    const page = await openPage(browser);
    assert.equal(await page.locator('.hero-bg-slide').count(), 6);
    await page.locator('#home-title').hover();
    const held = await activeSlide(page);
    await page.waitForTimeout(5600);
    assert.equal(await activeSlide(page), held, 'hover holds');
    await page.mouse.move(5, 890);
    await page.waitForFunction((from) => [...document.querySelectorAll('.hero-bg-slide')].findIndex((img) => img.classList.contains('is-active')) !== from, held, { timeout: 7000 });
    await page.locator('.home-hero-action').focus();
    const focused = await activeSlide(page);
    await page.waitForTimeout(5600);
    assert.equal(await activeSlide(page), focused, 'focus inside the hero holds');
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  await journey('UX-06', 'the hero has no carousel controls and its images are decorative and out of the tab order', async () => {
    const page = await openPage(browser);
    assert.equal(await page.locator('[class*="hero-carousel"]').count(), 0, 'no caption, buttons or dots');
    const layer = await page.locator('.hero-bg').evaluate((el) => ({
      hidden: el.getAttribute('aria-hidden'),
      alts: [...el.querySelectorAll('img')].map((img) => img.getAttribute('alt')),
      focusable: el.querySelectorAll('a, button, [tabindex]').length,
    }));
    assert.deepEqual(layer, { hidden: 'true', alts: ['', '', '', '', '', ''], focusable: 0 });
    await page.locator('.skip-link').focus();
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => Boolean(document.activeElement?.closest('.hero-bg'))), false, 'Tab never enters the background');
    }
    await page.screenshot({ path: path.join(shots, 'goal21-journey-ux06-home.png') });
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  // ---- Sign-in journeys (AUTH + NAV + MOV) with two throwaway accounts on the running backend ----
  const password = 'Bl0ck!Lab-Goal21x';
  const stamp = Date.now().toString(36).slice(-6);
  // B has the longest nickname allowed (20 characters), for the signed-in header check.
  const accounts = [`g21a${stamp}`, `g21b${stamp}longnick12`];
  const api = async (url, options = {}) => fetch(base + url, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) } });
  const tokenFor = async (nickname) => (await (await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ nickname, password }) })).json()).token;
  for (const nickname of accounts) {
    const response = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ nickname, password, language: 'en' }) });
    assert.equal(response.status, 202, `register ${nickname}`);
  }

  async function signIn(page, nickname) {
    await page.waitForSelector('#signin-form');
    await page.fill('#login-nickname', nickname);
    await page.fill('#login-password', password);
    await page.locator('#signin-form button[type="submit"]').click();
  }
  const signedInAs = (page) => page.locator('#account-name').textContent({ timeout: 5000 }).catch(() => null);

  await journey('UX-07', 'phone: protected route → #entrar?proximo → back to it; Back skips sign-in; unsafe proximo falls back', async () => {
    const page = await openPage(browser, { width: 375, height: 760 });
    const startLength = await page.evaluate(() => history.length);
    await page.evaluate(() => { location.hash = '#configuracoes'; });
    await page.waitForFunction(() => location.hash === '#entrar?proximo=%23configuracoes');
    assert.equal(await page.evaluate(() => history.length), startLength + 1, 'the redirect replaced the entry');
    const columns = await page.evaluate(() => getComputedStyle(document.querySelector('.auth-intro')).display);
    assert.equal(columns, 'none', 'phone: the side panel is hidden, one column');
    await signIn(page, accounts[0]);
    await page.waitForFunction(() => location.hash === '#configuracoes');
    assert.equal(await signedInAs(page), accounts[0]);
    await page.screenshot({ path: path.join(shots, 'goal21-journey-ux07-settings-phone.png') });
    await page.goBack();
    await page.waitForFunction(() => location.hash === '#inicio');
    await page.locator('#topbar-logout-btn').click({ force: true }).catch(async () => {
      await page.locator('#menu-toggle').click();
      await page.locator('#topbar-logout-btn').click();
    });
    await page.waitForFunction(() => location.hash.startsWith('#entrar'));
    for (const unsafe of ['https%3A%2F%2Fevil.example', '%2F%2Fevil.example', '%23entrar', '%23redefinir-senha']) {
      await page.goto(`${base}/#entrar?proximo=${unsafe}`);
      await signIn(page, accounts[0]);
      await page.waitForFunction(() => !location.hash.startsWith('#entrar'));
      const landed = await page.evaluate(() => location.hash);
      assert.ok(['#inicio', '#primeiro-diagnostico'].includes(landed), `${unsafe} fell back to the default (${landed})`);
      await page.evaluate(() => document.querySelector('#topbar-logout-btn').click());
      await page.waitForFunction(() => location.hash.startsWith('#entrar'));
    }
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  await journey('UX-08', 'form: first invalid field focused, errors linked, one request per attempt, nickname kept after rejection', async () => {
    const page = await openPage(browser, { width: 375, height: 760, hash: '#entrar' });
    await page.waitForSelector('#signin-form');
    let logins = 0;
    page.on('request', (request) => { if (request.url().endsWith('/api/auth/login')) logins++; });
    await page.locator('#signin-form button[type="submit"]').click();
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'login-nickname', 'first invalid field focused');
    const field = page.locator('#login-nickname');
    assert.equal(await field.getAttribute('aria-invalid'), 'true');
    const describedBy = await field.getAttribute('aria-describedby');
    assert.ok(describedBy?.includes('login-nickname-error'), `aria-describedby=${describedBy}`);
    assert.notEqual((await page.locator('#login-nickname-error').textContent()).trim(), '');
    await field.fill(accounts[1]);
    assert.notEqual(await field.getAttribute('aria-invalid'), 'true', 'fixing the field clears its error');
    await page.fill('#login-password', 'Wrong!Passw0rd-x');
    await page.locator('#signin-form button[type="submit"]').evaluate((button) => { button.click(); button.click(); });
    await page.waitForFunction(() => !document.querySelector('#signin-form').hasAttribute('data-pending'));
    assert.equal(logins, 1, 'double submit sends one request');
    assert.equal(await field.inputValue(), accounts[1], 'the nickname is kept');
    assert.equal(await page.locator('#signin-form button[type="submit"]').isDisabled(), false, 'the form is usable again');
    await page.screenshot({ path: path.join(shots, 'goal21-journey-ux08-rejected.png') });
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  await journey('UX-09', 'restore: offline → retry restores; 403 keeps the session; 401 returns to sign-in', async () => {
    const token = await tokenFor(accounts[0]);
    const page = await openPage(browser, { hash: '#inicio' });
    await page.evaluate((value) => localStorage.setItem('bloco-lab-auth-token', value), token);
    await page.route('**/api/auth/me', (route) => route.abort('internetdisconnected'));
    // Load #configuracoes fresh so the stored token is read at start-up.
    await page.evaluate(() => history.replaceState(null, '', '#configuracoes'));
    await page.reload();
    await page.waitForSelector('[data-retry-session]');
    assert.equal(await page.evaluate(() => location.hash), '#configuracoes', 'offline keeps the route');
    await page.unroute('**/api/auth/me');
    await page.locator('[data-retry-session]').click();
    await page.waitForFunction((nick) => document.querySelector('#account-name')?.textContent === nick, accounts[0]);
    assert.equal(await page.locator('[data-retry-session]').count(), 0, 'retry restored access');
    await page.route('**/api/auth/me', (route) => route.fulfill({ status: 403, body: '' }));
    await page.reload();
    await page.waitForSelector('#session-status-title');
    assert.equal(await page.evaluate(() => localStorage.getItem('bloco-lab-auth-token')), token, '403 keeps the session');
    assert.equal(await page.evaluate(() => location.hash), '#configuracoes');
    await page.unroute('**/api/auth/me');
    await page.route('**/api/auth/me', (route) => route.fulfill({ status: 401, body: '' }));
    await page.reload();
    await page.waitForFunction(() => location.hash.startsWith('#entrar'));
    assert.equal(await page.evaluate(() => location.hash), '#entrar?proximo=%23configuracoes');
    assert.equal(await page.evaluate(() => localStorage.getItem('bloco-lab-auth-token')), null, '401 clears the session');
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  await journey('UX-10', 'sign-out then Back shows nothing private; late 401 and success from the old account are ignored', async () => {
    const page = await openPage(browser, { hash: '#inicio' });
    await page.evaluate(() => { location.hash = '#entrar'; });
    await signIn(page, accounts[0]);
    await page.waitForFunction((nick) => document.querySelector('#account-name')?.textContent === nick, accounts[0]);
    await page.evaluate(() => { location.hash = '#configuracoes'; });
    await page.waitForSelector('#main form, #main input');
    await page.evaluate(() => document.querySelector('#topbar-logout-btn').click());
    await page.waitForFunction(() => location.hash.startsWith('#entrar'));
    await page.goBack();
    await page.waitForTimeout(600);
    const privateText = await page.evaluate((nick) => document.querySelector('#main').textContent.includes(nick)
      || Boolean(document.querySelector('#main input[value]:not([type=password])')?.value), accounts[0]);
    assert.equal(privateText, false, 'Back after sign-out shows no private content');
    // A's slow requests answer after B has signed in: one with 401, one with a success body.
    // Only the first account's requests are held; the first answers 401, the rest a fake success.
    let firstAuth = null;
    let held = 0;
    await page.route('**/api/assessments/sessions/*/dashboard', async (route) => {
      const auth = route.request().headers().authorization;
      firstAuth ??= auth;
      if (auth !== firstAuth) return route.continue();
      const index = held++;
      await new Promise((resolve) => setTimeout(resolve, 2500));
      await route.fulfill(index === 0 ? { status: 401, body: '' } : { status: 200, contentType: 'application/json', body: '{"overallMasteryPercent":99}' });
    });
    await page.goto(`${base}/#entrar`);
    await signIn(page, accounts[0]);
    await page.waitForFunction((nick) => document.querySelector('#account-name')?.textContent === nick, accounts[0]);
    await page.evaluate(() => document.querySelector('#topbar-logout-btn').click());
    await page.waitForSelector('#signin-form');
    await signIn(page, accounts[1]);
    await page.waitForFunction((nick) => document.querySelector('#account-name')?.textContent === nick, accounts[1]);
    const landed = await page.evaluate(() => location.hash);
    await page.waitForTimeout(3500);
    assert.equal(await signedInAs(page), accounts[1], 'the late 401 from A did not sign B out');
    assert.equal(await page.evaluate(() => location.hash), landed, 'B keeps its destination');
    assert.equal(await page.locator('.motion-overlay.is-visible').count(), 0);
    assert.doesNotMatch(await page.locator('#account-progress').textContent(), /99%/, "A's late success is not shown to B");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  await journey('UX-01', 'signed-in desktop header: one row inside 72 px, no overlap with the menu or the progress row (1280 and 1440 px, both languages)', async () => {
    const token = await tokenFor(accounts[1]);
    for (const language of ['pt-BR', 'en']) {
      for (const width of [1280, 1440]) {
        const context = await browser.newContext({ viewport: { width, height: 900 } });
        await context.addInitScript(([lang, value]) => {
          localStorage.setItem('blocolab.language', lang);
          localStorage.setItem('bloco-lab-auth-token', value);
        }, [language, token]);
        const page = await context.newPage();
        if (process.env.STATIC_ROOT) await serveWorktree(page, process.env.STATIC_ROOT);
        await page.goto(`${base}/#inicio`);
        await page.waitForFunction((nick) => document.querySelector('#account-name')?.textContent === nick, accounts[1]);
        await page.waitForTimeout(300);
        const box = await page.evaluate(() => {
          const rect = (selector) => document.querySelector(selector)?.getBoundingClientRect();
          const inner = rect('.topbar-inner'); const controls = rect('.topbar-controls'); const nav = rect('.navigation');
          const progress = rect('#account-progress');
          return { innerH: inner.height, innerBottom: inner.bottom, controlsH: controls.height, controlsBottom: controls.bottom,
            gap: controls.left - nav.right, progressTop: progress?.top ?? null, topbarBottom: rect('.topbar').bottom,
            scrollWidth: document.scrollingElement.scrollWidth, innerWidth: window.innerWidth };
        });
        const where = `${language} ${width}px ${JSON.stringify(box)}`;
        assert.equal(Math.round(box.innerH), 72, `header height ${where}`);
        assert.ok(box.controlsH <= 48 && box.controlsBottom <= box.innerBottom, `controls on one row inside the header ${where}`);
        assert.ok(box.gap >= 8, `menu and controls do not touch ${where}`);
        if (box.progressTop !== null) assert.ok(box.progressTop >= box.innerBottom - 1, `progress row below the header row ${where}`);
        assert.ok(box.scrollWidth <= box.innerWidth, `no sideways scroll ${where}`);
        if (width === 1280) await page.screenshot({ path: path.join(shots, `goal21-journey-ux01-header-${language}.png`), clip: { x: 0, y: 0, width, height: 140 } });
        assert.deepEqual(page.errors ?? [], []);
        await context.close();
      }
    }
  });

  await journey('UX-04', 'a slow route shows the indicator with its translated status (pt-BR, en, reduced motion) and clears it when the page is ready', async () => {
    const token = await tokenFor(accounts[0]);
    const expected = {
      'pt-BR': require(path.join(staticDir, 'i18n', 'pt-BR.json')).motion.loading,
      en: require(path.join(staticDir, 'i18n', 'en.json')).motion.loading,
    };
    for (const [language, reducedMotion] of [['pt-BR', 'no-preference'], ['en', 'no-preference'], ['en', 'reduce']]) {
      const where = `${language} ${reducedMotion}`;
      const page = await openPage(browser, { reducedMotion });
      await page.evaluate(([lang, value]) => {
        localStorage.setItem('blocolab.language', lang);
        localStorage.setItem('bloco-lab-auth-token', value);
      }, [language, token]);
      await page.reload();
      await page.waitForFunction((nick) => document.querySelector('#account-name')?.textContent === nick, accounts[0]);
      // From here on every API answer takes 900 ms, so #configuracoes waits on its account request.
      await page.route('**/api/**', async (route) => { await new Promise((resolve) => setTimeout(resolve, 900)); await route.continue(); });
      await page.evaluate(() => { window.__nav.length = 0; location.hash = '#configuracoes'; });
      await page.locator('.motion-overlay.is-visible').waitFor({ state: 'attached', timeout: 3000 });
      const status = await page.locator('.motion-overlay .motion-status').evaluate((node) => ({ text: node.textContent, role: node.getAttribute('role') }));
      assert.equal(status.role, 'status', `${where}: the status is announced`);
      assert.equal(status.text, expected[language], `${where}: the status reads the translated loading text`);
      if (language === 'pt-BR') await page.screenshot({ path: path.join(shots, 'goal21-journey-ux04-indicator.png') });
      await page.waitForFunction(() => window.__nav.some((line) => line.startsWith('complete') && line.endsWith('#configuracoes')), null, { timeout: 15000 });
      await page.waitForTimeout(500);
      assert.equal(await page.locator('.motion-overlay.is-visible').count(), 0, `${where}: the indicator clears`);
      assert.equal(await page.locator('#settings-title').count(), 1, `${where}: Settings rendered before complete`);
      assert.deepEqual(page.errors, []);
      await page.context().close();
    }
  });

  for (const nickname of accounts) {
    const token = await tokenFor(nickname);
    const response = await api('/api/account', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    console.log(`cleanup ${nickname}: ${response.status}`);
  }

  await browser.close();
  const failed = results.filter((r) => r.status !== 'passed');
  console.log(`\n${results.length - failed.length}/${results.length} journeys passed`);
  process.exitCode = failed.length ? 1 : 0;
})();
