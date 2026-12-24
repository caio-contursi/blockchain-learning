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
    // The page itself, without the hero's background videos: their fades are not page changes (Goal 24).
    window.inPage = (el) => Boolean(el?.closest?.('#main') && !el.closest('.hero-bg'));
    if (sessionStorage.getItem('g22-seeded')) return;
    sessionStorage.setItem('g22-seeded', '1');
    localStorage.setItem('blocolab.language', language);
    localStorage.setItem('blocolab.labTutorial', 'skipped');
    for (const lab of ['aula-1', 'lab-hash', 'lab-block', 'lab-chain', 'lab-distributed', 'lab-tokens', 'lab-coinbase']) localStorage.setItem(`blocolab.tour.${lab}`, 'seen');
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

// Covers: UX-13 (Goal 23): the drawer is used only below 768 px.
const MENU_COLLAPSES_BELOW = 768;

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
              if (before.items.length !== 4 || after.items.length !== 4) failures.push(`${label}: ${before.items.length}/${after.items.length} items`);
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
      assert.deepEqual(names, ['Home', 'Laboratory', 'Assessments', 'Career', 'Sign in']);
      const hidden = await page.evaluate(() => [...document.querySelectorAll('.steady-label-alt')]
        .every((el) => el.getAttribute('aria-hidden') === 'true' && getComputedStyle(el).visibility === 'hidden'));
      assert.ok(hidden, 'every inactive label is aria-hidden and invisible');
      const snapshot = await page.locator('#site-header').ariaSnapshot();
      for (const word of ['Início', 'Laboratório', 'Avaliações', 'Carreira', 'Entrar']) assert.ok(!snapshot.includes(word), `${word} not exposed: ${snapshot}`);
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

  // ---------------------------------------------------------------- G2. Menu slide
  if (wants('G2')) {
    // Mid-slide state: the track's x, the old page copy's x, and whether anything sideways scrolls.
    const slideState = (page) => page.evaluate(() => {
      const x = (el) => (el ? new DOMMatrixReadOnly(getComputedStyle(el).transform).m41 : null);
      const trilho = document.querySelector('#main .trilho');
      const ghost = document.querySelector('.page-slide-ghost');
      return {
        track: trilho ? x(trilho) : null,
        trackRunning: Boolean(trilho?.getAnimations().length),
        ghost: ghost ? x(ghost) : null,
        ghostHidden: ghost ? ghost.inert && ghost.getAttribute('aria-hidden') === 'true' : null,
        incoming: ghost ? x(document.querySelector('#main').firstElementChild) : null,
        animations: document.getAnimations().filter((a) => a.playState === 'running' && inPage(a.effect?.target)).length,
        sideways: document.scrollingElement.scrollWidth > innerWidth,
        headerMoving: document.querySelector('#site-header').getAnimations({ subtree: true }).some((a) => a.playState === 'running' && /transform/.test(JSON.stringify(a.effect.getKeyframes()))),
      };
    });
    const atRest = (page) => page.waitForFunction(() => !document.querySelector('.page-slide-ghost')
      && !document.documentElement.classList.contains('is-page-sliding')
      && !document.querySelector('#main .trilho')?.getAnimations().length
      && document.querySelector('#main')?.getAttribute('aria-busy') !== 'true', null, { timeout: 8000 });
    const focusedH1 = (page) => page.evaluate(() => {
      const h1 = document.activeElement;
      return h1?.tagName === 'H1' && !h1.closest('[inert]') && h1.checkVisibility() ? h1.textContent.trim() : null;
    });
    const visibleH1s = (page) => page.evaluate(() => [...document.querySelectorAll('#main h1')]
      .filter((h) => !h.closest('[inert]') && h.checkVisibility()).length);
    // Waits for a frame inside the slide (the first frame can come a little after the click), then reads the state.
    const midSlide = async (page) => {
      await page.waitForFunction(() => document.getAnimations().some((a) => inPage(a.effect?.target)
        && a.playState === 'running' && a.currentTime > 40 && a.currentTime < 400), null, { timeout: 5000, polling: 'raf' });
      return slideState(page);
    };
    const clickMenu = async (page, label) => page.locator('#navigation .nav-item', { hasText: label }).click();

    await journey('UX-03', 'menu click slides the page in menu order', async () => {
      const page = await openPage(browser, { lang: 'en' });
      // Home -> Laboratory: the track slides left (new page from the right), header still, no sideways scroll.
      await clickMenu(page, 'Laboratory');
      const toLab = await midSlide(page);
      assert.ok(toLab.trackRunning, 'track slides');
      assert.ok(toLab.track < 0 && toLab.track > -1280, `track mid-way (${toLab.track})`);
      assert.equal(toLab.sideways, false, 'no sideways scrollbar mid-slide');
      assert.equal(toLab.headerMoving, false, 'header stays still');
      await page.screenshot({ path: path.join(shots, 'goal22-r2-mid-slide-home-to-lab-en-1280.png') });
      await atRest(page);
      assert.equal(await page.evaluate(() => location.hash), '#laboratorio');
      assert.equal(await focusedH1(page), await page.locator('.painel[data-vista="explorar"] h1').innerText());
      assert.equal(await page.locator('.painel[data-vista="inicio"]').evaluate((p) => p.inert && p.getAttribute('aria-hidden') === 'true'), true);

      // Laboratory -> Assessments (signed out: sign-in page), right: the old page leaves left, the new one comes from the right.
      await clickMenu(page, 'Assessments');
      const toAssess = await midSlide(page);
      assert.ok(toAssess.ghost < 0, `old page leaves to the left (${toAssess.ghost})`);
      assert.ok(toAssess.incoming > 0, `new page comes from the right (${toAssess.incoming})`);
      assert.equal(toAssess.ghostHidden, true, 'the old page copy is inert and aria-hidden');
      assert.equal(toAssess.sideways, false);
      await atRest(page);
      assert.match(await page.evaluate(() => location.hash), /^#entrar\?proximo=/);
      assert.equal(await visibleH1s(page), 1);
      assert.ok(await focusedH1(page), 'focus on the sign-in h1');

      // Sign-in (for Assessments) -> Home from the footer's Main menu: left.
      await page.locator('#site-footer a[href="#inicio"]').first().click();
      const toHome = await midSlide(page);
      assert.ok(toHome.ghost > 0 && toHome.incoming < 0, `left: old ${toHome.ghost}, new ${toHome.incoming}`);
      await atRest(page);
      assert.equal(await page.evaluate(() => location.hash), '#inicio');

      // Back (to the sign-in page for Assessments): the same rule, right.
      await page.goBack();
      const back = await midSlide(page);
      assert.ok(back.ghost < 0 && back.incoming > 0, `Back slides right: old ${back.ghost}, new ${back.incoming}`);
      await atRest(page);
      assert.match(await page.evaluate(() => location.hash), /^#entrar/);
      // Forward (to Home): left.
      await page.goForward();
      const forward = await midSlide(page);
      assert.ok(forward.ghost > 0 && forward.incoming < 0, `Forward slides left: old ${forward.ghost}, new ${forward.incoming}`);
      await atRest(page);
      assert.equal(await page.locator('#navigation [aria-current="page"]').innerText(), 'Home');
      assert.ok(await focusedH1(page));

      // The current page's item does nothing.
      await page.evaluate(() => window.scrollTo(0, 400));
      // Mouse at the item's position: a locator click would first scroll the sticky header "into view" (to the top).
      const home = await page.locator('#navigation .nav-item', { hasText: 'Home' }).boundingBox();
      await page.mouse.click(home.x + home.width / 2, home.y + home.height / 2);
      await page.waitForTimeout(300);
      assert.equal((await slideState(page)).animations, 0, 'no slide');
      assert.equal(await page.evaluate(() => Math.round(scrollY)), 400, 'no scroll');
      assert.deepEqual(page.errors, []);
      await page.context().close();
    });

    await journey('UX-03', 'other navigations stay instant: hero action, logo, links inside pages', async () => {
      const page = await openPage(browser, { lang: 'en' });
      await page.locator('#main a[href="#laboratorio"]').first().click();
      await page.waitForTimeout(80);
      assert.equal((await slideState(page)).animations, 0, 'hero action is instant');
      await page.waitForFunction(() => location.hash === '#laboratorio');
      await page.locator('#main a[href="#lab-hash"]').first().click();
      await settle(page);
      assert.equal((await slideState(page)).animations, 0, 'lab card is instant');
      await page.locator('.brand').click();
      await page.waitForFunction(() => location.hash === '#inicio');
      await page.waitForTimeout(80);
      assert.equal((await slideState(page)).animations, 0, 'logo is instant');
      assert.deepEqual(page.errors, []);
      await page.context().close();
    });

    await journey('UX-04', 'a fast double click (Laboratory then Assessments) ends on Assessments with one page shown', async () => {
      for (const signedIn of [false, true]) {
        const page = await openPage(browser, { lang: 'en', token: signedIn ? await account() : null });
        await clickMenu(page, 'Laboratory');
        await page.waitForTimeout(120);
        await clickMenu(page, 'Assessments');
        await page.waitForFunction(() => /^#(avaliacoes|entrar)/.test(location.hash));
        await page.waitForTimeout(1200); // the Assessments page loads, then slides
        await atRest(page);
        const hash = await page.evaluate(() => location.hash);
        assert.ok(signedIn ? hash === '#avaliacoes' : hash.startsWith('#entrar?proximo='), `${signedIn}: ended on ${hash}`);
        assert.equal(await visibleH1s(page), 1, 'one page shown');
        assert.equal(await page.evaluate(() => document.querySelectorAll('.page-slide-ghost, .is-page-sliding').length), 0);
        if (signedIn) assert.equal(await page.locator('#navigation [aria-current="page"]').innerText(), 'Assessments');
        assert.ok(await focusedH1(page), 'focus on the new h1');
        assert.equal(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth), true);
        assert.deepEqual(page.errors, []);
        await page.context().close();
      }
    });

    await journey('UX-05', 'reduced motion: menu clicks change the page at once', async () => {
      const page = await openPage(browser, { lang: 'en', reducedMotion: 'reduce' });
      for (const label of ['Laboratory', 'Assessments', 'Home']) {
        await clickMenu(page, label);
        await page.waitForTimeout(60);
        const state = await slideState(page);
        assert.equal(state.animations, 0, `${label}: no animation`);
        assert.equal(state.ghost, null, `${label}: no old page copy`);
        await settle(page);
      }
      await page.context().close();
    });

    await journey('UX-03', 'drawer menu at 375 px slides too and the drawer closes', async () => {
      const page = await openPage(browser, { lang: 'pt-BR', width: 375, height: 812 });
      await page.locator('#menu-toggle').click();
      await clickMenu(page, 'Laboratório');
      const state = await midSlide(page);
      assert.ok(state.trackRunning, 'track slides');
      assert.equal(state.sideways, false);
      await atRest(page);
      assert.equal(await page.locator('#menu-toggle').getAttribute('aria-expanded'), 'false');
      assert.equal(await page.evaluate(() => location.hash), '#laboratorio');
      await page.context().close();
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
