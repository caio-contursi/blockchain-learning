// Goal 23 P4 journeys: menu from 768 px (UX-13), compact footer (UX-14), How it works on Home only (UX-15),
// no Continue card (BIZ-02) and the empty Career page (UX-16).
// Usage: node goal23-journeys.cjs [baseUrl]   (default http://localhost:8080)
// STATIC_ROOT=<repo root> serves that tree's front end over the running backend (see serve-worktree.cjs).
// ONLY=UX-13,UX-14 runs some sections. Screenshots go to src/test/e2e/target/e2e/goal23-*.png.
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

const settle = (page) => page.waitForFunction(() => document.querySelector('#main')?.getAttribute('aria-busy') !== 'true'
  && document.querySelector('#main h1') && !document.querySelector('[data-auth-pending]'));

async function openPage(browser, { width = 1280, height = 900, reducedMotion = 'no-preference', hash = '#inicio', lang = 'pt-BR', token = null } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (error) => page.errors.push(error.message));
  if (process.env.STATIC_ROOT) await serveWorktree(page, process.env.STATIC_ROOT);
  await page.addInitScript(([language, value]) => {
    if (sessionStorage.getItem('g23-seeded')) return;
    sessionStorage.setItem('g23-seeded', '1');
    localStorage.setItem('blocolab.language', language);
    localStorage.setItem('blocolab.labTutorial', 'skipped');
    for (const lab of ['aula-1', 'lab-hash', 'lab-block', 'lab-chain', 'lab-distributed', 'lab-tokens', 'lab-coinbase']) localStorage.setItem(`blocolab.tour.${lab}`, 'seen');
    if (value) localStorage.setItem('bloco-lab-auth-token', value);
  }, [lang, token]);
  await page.goto(`${base}/${hash}`);
  await settle(page);
  return page;
}

/** Boxes of the header parts, or null when a part is not displayed. */
const headerLayout = (page) => page.evaluate(() => {
  const box = (selector) => {
    const element = document.querySelector(selector);
    if (!element || !element.checkVisibility()) return null;
    const r = element.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  };
  return {
    burger: box('#menu-toggle'),
    brand: box('.topbar-inner > .brand'),
    navigation: box('#navigation'),
    controls: box('.topbar-controls'),
    items: [...document.querySelectorAll('#navigation .nav-item')].map((item) => item.getAttribute('href')),
    sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});

const DRAWER_BELOW = 768;

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const password = 'Bl0ck!Lab-Goal23x';
  const nickname = `g23p4${Date.now().toString(36).slice(-6)}longnick`.slice(0, 20); // the longest nickname allowed
  const api = async (url, options = {}) => fetch(base + url, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) } });
  const tokenFor = async () => (await (await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ nickname, password }) })).json()).token;
  let token = null;
  const account = async () => {
    if (token) return token;
    const response = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ nickname, password, language: 'en' }) });
    assert.equal(response.status, 202, `register ${nickname}`);
    token = await tokenFor();
    // Finish the first diagnostic, so Assessments opens and the report has a recommended workshop.
    const auth = { Authorization: `Bearer ${token}` };
    let state = await (await api('/api/assessments/first-diagnostic', { method: 'POST', headers: auth })).json();
    for (let i = 0; state.question && i < 40; i += 1) {
      const answer = { questionId: state.question.id, selectedOption: 0, responseTimeMs: 4000, optionSwitches: 0 };
      state = await (await api('/api/assessments/first-diagnostic/answer', { method: 'POST', headers: auth, body: JSON.stringify(answer) })).json();
    }
    assert.equal(state.status, 'completed', 'first diagnostic finished');
    return token;
  };

  // ------------------------------------------------------------- UX-13 menu breakpoint
  if (wants('UX-13')) {
    for (const signedIn of [false, true]) {
      for (const lang of ['pt-BR', 'en']) {
        await journey('UX-13', `header at 320 to 1440 px, ${lang}, ${signedIn ? 'signed in with a 20-character nickname' : 'signed out'}`, async () => {
          for (const [width, height] of [[320, 700], [375, 812], [767, 900], [768, 900], [1024, 900], [1211, 849], [1280, 900], [1440, 900]]) {
            const page = await openPage(browser, { width, height, lang, hash: '#carreira', token: signedIn ? await account() : null });
            const layout = await headerLayout(page);
            assert.equal(layout.sideways, false, `${width}: no sideways scroll`);
            assert.deepEqual(layout.items, ['#inicio', '#laboratorio', '#avaliacoes', '#carreira'], `${width}: menu order`);
            if (width < DRAWER_BELOW) {
              assert.ok(layout.burger, `${width}: menu button shown`);
              assert.equal(layout.navigation, null, `${width}: menu inside the closed drawer`);
            } else {
              assert.equal(layout.burger, null, `${width}: no menu button`);
              assert.ok(layout.navigation && layout.controls, `${width}: menu and controls shown`);
              assert.ok(layout.brand.right <= layout.navigation.left, `${width}: brand clear of the menu`);
              const sameRow = layout.controls.top < layout.navigation.bottom;
              if (sameRow) assert.ok(layout.navigation.right <= layout.controls.left, `${width}: menu clear of the controls`);
              if (width >= 1024) assert.ok(sameRow, `${width}: one row from 1024 px`);
            }
            if (width === 1211 || width === 768) await page.screenshot({ path: path.join(shots, `goal23-header-${width}-${lang}-${signedIn ? 'in' : 'out'}.png`) });
            assert.deepEqual(page.errors, [], `${width}: page errors`);
            await page.context().close();
          }
        });
      }
    }

    await journey('UX-13', 'drawer at 375 px: expanded state, Escape returns focus, resizing to 1024 closes it', async () => {
      const page = await openPage(browser, { width: 375, height: 812, lang: 'en' });
      const toggle = page.locator('#menu-toggle');
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      await toggle.click();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      await page.locator('#navigation .nav-item[href="#carreira"]').waitFor({ state: 'visible' });
      await page.keyboard.press('Escape');
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'menu-toggle', 'focus back on the menu button');
      await toggle.click();
      await page.setViewportSize({ width: 1024, height: 812 });
      await page.waitForFunction(() => document.querySelector('#menu-toggle').getAttribute('aria-expanded') === 'false');
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains('menu-open')), false, 'scrolling unlocked');
      const layout = await headerLayout(page);
      assert.equal(layout.burger, null);
      assert.ok(layout.navigation);
      await page.context().close();
    });
  }

  // ------------------------------------------------------------- UX-14 footer
  if (wants('UX-14')) {
    await journey('UX-14', 'footer: no tagline, Career in Main menu, credit under a divider, no underline in any state', async () => {
      for (const theme of ['light', 'dark']) {
        const page = await openPage(browser, { lang: 'en', hash: '#laboratorio' });
        if (theme === 'dark') await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
        const footer = page.locator('#site-footer');
        assert.equal(await footer.locator('.footer-tagline').count(), 0, 'no tagline');
        const text = await footer.innerText();
        assert.doesNotMatch(text, /Hands-on blockchain lessons|Aulas práticas de blockchain/);
        assert.match(text, /Anders Brownworth/);
        assert.deepEqual(await footer.locator('#footer-menu-title + .footer-links a').evaluateAll((links) => links.map((a) => a.getAttribute('href'))),
          ['#inicio', '#laboratorio', '#avaliacoes', '#carreira']);
        assert.equal(await footer.locator('.footer-bottom').evaluate((el) => getComputedStyle(el).borderTopStyle), 'solid', 'divider');
        const links = footer.locator('a');
        for (let i = 0; i < await links.count(); i += 1) {
          const link = links.nth(i);
          assert.equal(await link.evaluate((a) => getComputedStyle(a).textDecorationLine), 'none', `link ${i} at rest`);
          await link.hover();
          assert.equal(await link.evaluate((a) => getComputedStyle(a).textDecorationLine), 'none', `link ${i} on hover`);
        }
        await links.first().focus();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        const focus = await links.first().evaluate((a) => ({ line: getComputedStyle(a).textDecorationLine, outline: getComputedStyle(a).outlineStyle }));
        assert.deepEqual(focus, { line: 'none', outline: 'solid' }, 'keyboard focus: ring, no underline');
        await footer.screenshot({ path: path.join(shots, `goal23-footer-1280-${theme}.png`) });
        await page.context().close();
      }
    });

    await journey('UX-14', 'a first load away from Home shows the footer in the page language; groups stack on a phone', async () => {
      const page = await openPage(browser, { lang: 'en', hash: '#laboratorio', width: 375, height: 812 });
      assert.equal(await page.locator('#footer-menu-title').innerText(), await page.evaluate(() => document.documentElement.lang === 'en' ? document.querySelector('#footer-menu-title').innerText : ''), 'footer heading in English');
      assert.doesNotMatch(await page.locator('#site-footer').innerText(), /Menu principal|Privacidade/);
      const lefts = await page.locator('#site-footer .rodape > *').evaluateAll((items) => items.map((el) => Math.round(el.getBoundingClientRect().left)));
      assert.equal(new Set(lefts).size, 1, `stacked on one left edge: ${lefts}`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
      await page.locator('#site-footer').screenshot({ path: path.join(shots, 'goal23-footer-375-en.png') });
      await page.context().close();
    });
  }

  // ------------------------------------------------------------- UX-15 How it works on Home only
  if (wants('UX-15')) {
    const stepsShown = (page) => page.evaluate(() => {
      const steps = document.querySelectorAll('#como-funciona');
      const visible = [...steps].filter((el) => el.checkVisibility());
      const focusable = visible.flatMap((el) => [...el.querySelectorAll('a, button, [tabindex]')]);
      return { count: steps.length, visible: visible.length, focusable: focusable.length };
    });

    /** Waits up to 3 s (menu slides, Back and Forward) for How it works to be shown or hidden. */
    const expectSteps = async (page, shown, label) => {
      try {
        await page.waitForFunction((want) => [...document.querySelectorAll('#como-funciona')].filter((el) => el.checkVisibility()).length === want,
          shown ? 1 : 0, { timeout: 3000 });
      } catch {
        assert.fail(`${label}: How it works ${shown ? 'missing' : 'still shown'} (${JSON.stringify(await stepsShown(page))}) ${JSON.stringify(await page.evaluate(() => ({ log: window.__log, hidden: document.querySelector('#como-funciona')?.hidden, vista: document.querySelector('.janela')?.dataset.vista, inicioInert: document.querySelector('.painel[data-vista=inicio]')?.inert, hash: location.hash })))}`);
      }
    };

    await journey('UX-15', 'How it works shows once on #inicio and nowhere else, on direct loads (guest)', async () => {
      for (const hash of ['#inicio', '#diagnostico', '#primeiro-diagnostico', '#diagnostico-inicial', '#laboratorio', '#aula-1', '#lab-hash', '#entrar', '#privacidade', '#carreira']) {
        const page = await openPage(browser, { hash, lang: 'en' });
        const state = await stepsShown(page);
        if (hash === '#inicio') assert.deepEqual(state, { count: 1, visible: 1, focusable: 0 }, hash);
        else assert.equal(state.visible, 0, `${hash}: hidden`);
        await page.context().close();
      }
    });

    await journey('UX-15', 'signed in: hidden on the diagnostic, Assessments and settings; Back, Forward and refresh keep it right', async () => {
      const page = await openPage(browser, { hash: '#inicio', lang: 'pt-BR', token: await account() });
      await expectSteps(page, true, '#inicio');
      await page.evaluate(() => {
        window.__log = [];
        const watch = () => {
          const el = document.querySelector('#como-funciona');
          if (el && !el.__watched) { el.__watched = true; new MutationObserver(() => window.__log.push(`${location.hash} hidden=${el.hidden}`)).observe(el, { attributes: true }); window.__log.push(`${location.hash} new node hidden=${el.hidden}`); }
        };
        watch();
        new MutationObserver(watch).observe(document.querySelector('#main'), { childList: true, subtree: true });
        addEventListener('hashchange', () => window.__log.push('hashchange ' + location.hash));
      });
      for (const hash of ['#diagnostico', '#primeiro-diagnostico', '#laboratorio', '#avaliacoes', '#configuracoes', '#carreira']) {
        await page.evaluate((h) => { location.hash = h; }, hash);
        await page.waitForFunction((h) => location.hash === h, hash);
        await settle(page);
        await expectSteps(page, false, `${hash} after navigation`);
      }
      for (let i = 0; i < 6; i += 1) {
        await page.goBack();
        await settle(page);
        await page.waitForTimeout(150);
      }
      assert.equal(await page.evaluate(() => location.hash), '#inicio');
      await expectSteps(page, true, 'Back to #inicio');
      await page.goForward();
      await settle(page);
      await expectSteps(page, false, 'Forward to #diagnostico');
      await page.reload();
      await settle(page);
      await expectSteps(page, false, 'refresh on #diagnostico');
      assert.deepEqual(page.errors, []);
      await page.context().close();
    });
  }

  // ------------------------------------------------------------- BIZ-02 no Continue card
  if (wants('BIZ-02')) {
    await journey('BIZ-02', 'no Continue card for a guest with progress or a signed-in learner with a finished diagnostic; Lab keeps the recommendation', async () => {
      const progress = JSON.stringify({ onboarding: { level: 'beginner', goal: 'curious', time: '15' }, lessons: { 'lesson-1': 'started' } });
      for (const signedIn of [false, true]) {
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
        const page = await context.newPage();
        if (process.env.STATIC_ROOT) await serveWorktree(page, process.env.STATIC_ROOT);
        await page.addInitScript(([value, tokenValue]) => {
          if (sessionStorage.getItem('g23-seeded')) return;
          sessionStorage.setItem('g23-seeded', '1');
          localStorage.setItem('blocolab.progress', value);
          if (tokenValue) localStorage.setItem('bloco-lab-auth-token', tokenValue);
        }, [progress, signedIn ? await account() : null]);
        await page.goto(`${base}/#inicio`);
        await settle(page);
        await page.waitForTimeout(800);
        assert.equal(await page.locator('#home-continue, .home-continue-card').count(), 0, `${signedIn ? 'signed in' : 'guest'}: no Continue`);
        await page.reload();
        await settle(page);
        await page.waitForTimeout(500);
        assert.equal(await page.locator('#home-continue, .home-continue-card').count(), 0, 'still gone after a reload');
        if (signedIn) {
          assert.ok(await page.locator('.home-hero-quiz').isVisible(), 'Take/Retake action still on Home');
          await page.evaluate(() => { location.hash = '#laboratorio'; });
          await page.locator('.lab-home-diagnostic-recommendation').first().waitFor({ state: 'visible', timeout: 5000 });
        }
        await context.close();
      }
    });
  }

  // ------------------------------------------------------------- UX-16 Career
  if (wants('UX-16')) {
    for (const [lang, label] of [['pt-BR', 'Carreira'], ['en', 'Career']]) {
      await journey('UX-16', `#carreira in ${lang}: translated title, named page, active menu item, empty main`, async () => {
        const page = await openPage(browser, { hash: '#carreira', lang, width: 1211, height: 849 });
        assert.equal(await page.title(), `${label} · BlockLab`);
        const heading = page.locator('#main h1');
        assert.equal((await heading.textContent()).trim(), label, 'accessible page name');
        assert.equal(await heading.evaluate((h) => h.getBoundingClientRect().width <= 1), true, 'heading is screen-reader only');
        const item = page.locator('#navigation .nav-item[href="#carreira"]');
        assert.equal(await item.getAttribute('aria-current'), 'page');
        assert.match(await item.innerText(), new RegExp(label));
        const visibleText = await page.locator('#main').evaluate((main) => {
          const copy = main.cloneNode(true);
          copy.querySelectorAll('.sr-only').forEach((el) => el.remove());
          return copy.textContent.trim();
        });
        assert.equal(visibleText, '', 'no visible copy, cards or calls to action');
        assert.equal(await page.locator('#main :is(a, button, img)').count(), 0);
        assert.equal(await page.locator('#site-footer a[href="#carreira"]').count(), 1, 'footer Main menu link');
        await page.screenshot({ path: path.join(shots, `goal23-career-1211-${lang}.png`) });
        await page.context().close();
      });
    }

    await journey('UX-16', 'Career from the menu, Back, Forward and refresh; slide order Home, Laboratory, Assessments, Career', async () => {
      const page = await openPage(browser, { hash: '#laboratorio', lang: 'en' });
      await page.locator('#navigation .nav-item[href="#carreira"]').click();
      await page.waitForFunction(() => location.hash === '#carreira');
      await settle(page);
      const direction = await page.evaluate(async () => (await import('./motion.js')).menuSlideDirection('laboratorio', 'carreira'));
      assert.equal(direction, 'right', 'Career is to the right of the Laboratory');
      await page.goBack();
      await page.waitForFunction(() => location.hash === '#laboratorio');
      await settle(page);
      await page.goForward();
      await page.waitForFunction(() => location.hash === '#carreira');
      await settle(page);
      await page.reload();
      await settle(page);
      assert.equal(await page.title(), 'Career · BlockLab');
      assert.deepEqual(page.errors, []);
      await page.context().close();
    });

    await journey('UX-16', 'reduced motion: Career opens at once from the drawer at 375 px', async () => {
      const page = await openPage(browser, { hash: '#inicio', lang: 'pt-BR', width: 375, height: 812, reducedMotion: 'reduce' });
      await page.locator('#menu-toggle').click();
      await page.locator('#navigation .nav-item[href="#carreira"]').click();
      await page.waitForFunction(() => location.hash === '#carreira');
      await settle(page);
      assert.equal(await page.locator('#menu-toggle').getAttribute('aria-expanded'), 'false', 'drawer closes');
      assert.equal(await page.evaluate(() => document.getAnimations().length), 0, 'no running animation');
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
  fs.writeFileSync(path.join(shots, 'goal23-journeys-results.json'), JSON.stringify(results, null, 2));
  process.exitCode = failed.length ? 1 : 0;
})();
