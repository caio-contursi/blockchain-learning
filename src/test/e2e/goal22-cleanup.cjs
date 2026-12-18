// Goal 22 design cleanup journeys: header (A), hero (B), class pages (C), page changes (D), quiz (E), footer (F).
// Usage: node goal22-cleanup.cjs [baseUrl]   (default http://localhost:8080)
// STATIC_ROOT=<repo root> serves that tree's front end over the running backend (see serve-worktree.cjs).
// ONLY=A,C runs some sections. Screenshots go to src/test/e2e/target/e2e/goal22-*.png.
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

async function openPage(browser, { width = 1280, height = 900, reducedMotion = 'no-preference', hash = '#inicio', lang = 'pt-BR', token = null, setup = null } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (error) => page.errors.push(error.message));
  if (process.env.STATIC_ROOT) await serveWorktree(page, process.env.STATIC_ROOT);
  if (setup) await setup(page);
  await page.addInitScript(([language, value]) => {
    if (sessionStorage.getItem('g22-seeded')) return;
    sessionStorage.setItem('g22-seeded', '1');
    localStorage.setItem('blocolab.language', language);
    if (value) localStorage.setItem('bloco-lab-auth-token', value);
  }, [lang, token]);
  await page.goto(`${base}/${hash}`);
  await settle(page);
  return page;
}

const settle = (page) => page.waitForFunction(() => document.querySelector('#main')?.getAttribute('aria-busy') !== 'true' && document.querySelector('#main h1'));
const box = (locator) => locator.boundingBox();

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const password = 'Bl0ck!Lab-Goal22x';
  const stamp = Date.now().toString(36).slice(-6);
  const nickname = `g22${stamp}longnick123`.slice(0, 20); // the longest nickname allowed, for the header row check
  const api = async (url, options = {}) => fetch(base + url, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) } });
  const tokenFor = async () => (await (await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ nickname, password }) })).json()).token;
  let token = null;
  const account = async () => {
    if (token) return token;
    const response = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ nickname, password, language: 'en' }) });
    assert.equal(response.status, 202, `register ${nickname}`);
    token = await tokenFor();
    return token;
  };

  // ---------------------------------------------------------------- A. Header
  if (wants('A')) {
    await journey('UX-01', 'menu items have no underline; the current item keeps its pill, aria-current and a focus outline', async () => {
      const page = await openPage(browser, { hash: '#laboratorio' });
      const current = page.locator('#navigation [aria-current="page"]');
      const after = await current.evaluate((el) => getComputedStyle(el, '::after').content);
      assert.equal(after, 'none', 'no ::after underline');
      const css = await current.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, deco: getComputedStyle(el).textDecorationLine }));
      assert.notEqual(css.bg, 'rgba(0, 0, 0, 0)', 'current item keeps its pill background');
      assert.equal(css.deco, 'none');
      await current.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
      assert.notEqual(outline, 'none', 'visible focus outline');
      await page.context().close();
    });

    for (const lang of ['pt-BR', 'en']) {
      await journey('PLT-05', `${lang}: one click anywhere on the PT/EN pill switches language; the button names the action`, async () => {
        const page = await openPage(browser, { lang });
        const button = page.locator('#lang-toggle');
        assert.equal(await page.locator('.lang-switch').count(), 1);
        assert.equal(await button.evaluate((el) => el.tagName), 'BUTTON');
        const expected = lang === 'en' ? ['Mudar para português', 'pt-BR'] : ['Switch to English', 'en'];
        assert.equal(await button.getAttribute('aria-label'), expected[0]);
        assert.equal(await button.getAttribute('lang'), expected[1]);
        // Click the half that is already active: it must still switch.
        const b = await box(button);
        const x = lang === 'en' ? b.x + b.width * 0.8 : b.x + b.width * 0.2;
        await page.mouse.click(x, b.y + b.height / 2);
        await page.waitForFunction((l) => document.documentElement.lang === l, expected[1]);
        assert.equal(await button.getAttribute('data-active'), expected[1]);
        assert.equal(await button.getAttribute('aria-label'), lang === 'en' ? 'Switch to English' : 'Mudar para português');
        // Keyboard: Enter switches back.
        await button.focus();
        await page.keyboard.press('Enter');
        await page.waitForFunction((l) => document.documentElement.lang === l, lang);
        assert.deepEqual(page.errors, []);
        await page.context().close();
      });
    }

    await journey('PLT-06', 'the language button shows the error and keeps its state when the change fails', async () => {
      // en.json fails from the start: the page also preloads the other language (G1), so block it before loading.
      const page = await openPage(browser, { lang: 'pt-BR', setup: (p) => p.route('**/i18n/en.json*', (route) => route.abort()) });
      await page.locator('#lang-toggle').click();
      await page.waitForSelector('#preferences [role="alert"]');
      assert.equal(await page.locator('#lang-toggle').getAttribute('data-active'), 'pt-BR');
      assert.equal(await page.locator('#lang-toggle').getAttribute('aria-label'), 'Switch to English');
      await page.context().close();
    });

    await journey('PLT-06', 'the theme switch toggles from a click at any point of its visible pill', async () => {
      const page = await openPage(browser);
      const toggle = page.locator('#theme-toggle');
      const track = await box(page.locator('#theme-toggle .theme-switch-track'));
      const points = [[0.08, 0.5], [0.5, 0.15], [0.92, 0.5], [0.5, 0.85]];
      for (const [fx, fy] of points) {
        const before = await toggle.getAttribute('aria-checked');
        await page.mouse.click(track.x + track.width * fx, track.y + track.height * fy);
        assert.notEqual(await toggle.getAttribute('aria-checked'), before, `click at ${fx},${fy}`);
      }
      const hit = await box(toggle);
      assert.ok(hit.height >= 44 && hit.width >= track.width, `theme hit area ${hit.width}x${hit.height}`);
      await page.context().close();
    });

    await journey('UX-03', 'the logo is a named link to Home; on Home it reloads, elsewhere it goes Home', async () => {
      const page = await openPage(browser, { hash: '#laboratorio', lang: 'en' });
      const brand = page.locator('.brand');
      assert.equal(await brand.getAttribute('href'), '#inicio');
      assert.equal(await brand.getAttribute('aria-label'), 'BlockLab, go to Home');
      await brand.click();
      await page.waitForFunction(() => location.hash === '#inicio');
      await page.evaluate(() => { window.__notReloaded = true; });
      await Promise.all([page.waitForEvent('load'), brand.click()]);
      await settle(page);
      assert.equal(await page.evaluate(() => window.__notReloaded), undefined, 'Home click reloads the page');
      assert.equal(await brand.getAttribute('href'), '#inicio', 'still a link on Home');
      await page.context().close();
    });

    for (const lang of ['pt-BR', 'en']) {
      await journey('UX-01', `${lang}: signed-in header on one row at 1024/1280/1440; nickname centred; the nickname is the profile link`, async () => {
        // Covers: ACC-14 (Goal 23): the separate settings button is gone; the nickname chip opens #configuracoes.
        const value = await account();
        for (const width of [1024, 1280, 1440]) {
          const page = await openPage(browser, { width, lang, token: value });
          await page.waitForSelector('#account-name', { state: 'attached' });
          const collapsed = await page.locator('#menu-toggle').isVisible();
          if (collapsed) {
            // Below 1280 px the header row is the logo and the menu button; the controls live in the open menu.
            const brand = await box(page.locator('.brand'));
            const toggle = await box(page.locator('#menu-toggle'));
            assert.ok(Math.abs((brand.y + brand.height / 2) - (toggle.y + toggle.height / 2)) < 6, `${width}px logo and menu button on one row`);
            await page.locator('#menu-toggle').click();
            await page.waitForSelector('#account-name', { state: 'visible' });
          }
          const chip = await box(page.locator('#account-name'));
          const mid = (b) => b.y + b.height / 2;
          assert.equal(await page.locator('#topbar-auth a[href="#configuracoes"]').count(), 1, `${width}px one profile link`);
          assert.equal(await page.locator('#account-name').getAttribute('href'), '#configuracoes', `${width}px the chip is the profile link`);
          if (!collapsed) {
            const brand = await box(page.locator('.brand'));
            const logout = await box(page.locator('#topbar-logout-btn'));
            const nav = await box(page.locator('#navigation'));
            for (const [name, b] of [['brand', brand], ['nav', nav], ['logout', logout]]) {
              assert.ok(Math.abs(mid(b) - mid(chip)) < 6, `${width}px ${name} on the chip's row`);
            }
          }
          assert.ok(chip.height >= 24 && chip.width >= 24, 'WCAG 2.5.8');
          const centred = await page.locator('#account-name').evaluate((el, name) => {
            // A long nickname is cut with an ellipsis; the full name stays in the accessible name and the tooltip.
            if (el.scrollWidth > el.clientWidth + 1) {
              return getComputedStyle(el).textOverflow === 'ellipsis' && el.getAttribute('aria-label').startsWith(name) && el.title.includes(name);
            }
            const range = document.createRange();
            range.selectNodeContents(el);
            const text = range.getBoundingClientRect();
            const outer = el.getBoundingClientRect();
            return Math.abs((text.left - outer.left) - (outer.right - text.right)) <= 2 && Math.abs((text.top - outer.top) - (outer.bottom - text.bottom)) <= 2;
          }, nickname);
          assert.ok(centred, `${width}px nickname centred in the chip`);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
          if (width === 1280) await page.screenshot({ path: path.join(shots, `goal22-header-signed-in-${lang}-1280.png`), clip: { x: 0, y: 0, width, height: 90 } });
          await page.context().close();
        }
      });
    }
  }

  // ---------------------------------------------------------------- B. Home hero
  if (wants('B')) {
    for (const lang of ['pt-BR', 'en']) {
      await journey('UX-01', `${lang}: the hero shows the six images as a background with no controls, a still title and readable text at 320-1280 px`, async () => {
        for (const width of [320, 375, 1280]) {
          const page = await openPage(browser, { width, lang });
          const info = await page.evaluate(() => {
            const hero = document.querySelector('.home-hero');
            const layer = hero.querySelector('.hero-bg');
            const title = document.querySelector('#home-title');
            const r = (el) => el.getBoundingClientRect();
            return {
              slides: layer?.querySelectorAll('img').length,
              controls: document.querySelectorAll('[class*="hero-carousel"]').length,
              layerCovers: layer && r(layer).width >= r(hero).width - 1 && r(layer).height >= r(hero).height - 1,
              behind: layer && Number(getComputedStyle(layer).zIndex || 0) <= Number(getComputedStyle(title).zIndex || 0),
              titleAnimation: getComputedStyle(title).animationName,
              titleRunning: document.getAnimations().filter((a) => a.effect?.target === title || title.contains(a.effect?.target)).length,
              titleInside: r(title).right <= innerWidth && r(title).left >= 0,
              scroll: document.documentElement.scrollWidth <= innerWidth,
            };
          });
          assert.equal(info.slides, 6);
          assert.equal(info.controls, 0, 'no caption, arrows, pause or dots');
          assert.ok(info.layerCovers, `${width}: background fills the hero`);
          assert.equal(info.titleAnimation, 'none', 'title not animated');
          assert.equal(info.titleRunning, 0);
          assert.ok(info.titleInside && info.scroll, `${width}: title fits, no sideways scroll`);
          if (width !== 320) await page.locator('.home-hero').screenshot({ path: path.join(shots, `goal22-home-hero-${lang}-${width}.png`) });
          await page.context().close();
        }
      });
    }

    await journey('UX-01', 'hero captured over each of the six images, light and dark, for the contrast review (ratios in the P2 report)', async () => {
      for (const theme of ['light', 'dark']) {
        const page = await openPage(browser, { width: 1280 });
        if (theme === 'dark') await page.locator('#theme-toggle').click();
        for (let i = 0; i < 6; i++) {
          await page.evaluate((n) => document.querySelectorAll('.hero-bg-slide').forEach((img, k) => img.classList.toggle('is-active', k === n)), i);
          await page.waitForTimeout(1300);
          const shot = await page.locator('.home-hero').screenshot();
          fs.writeFileSync(path.join(shots, `goal22-contrast-${theme}-${i}.png`), shot);
        }
        await page.context().close();
      }
    });
  }

  // ---------------------------------------------------------------- C. Class pages
  if (wants('C')) {
    const finishBarAfterSimulator = (page) => page.evaluate(() => {
      const bar = document.querySelector('[data-class-finish-bar]');
      const mount = document.querySelector('#lab-mount');
      return Boolean(bar && mount && (mount.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING));
    });
    for (const lang of ['pt-BR', 'en']) {
      await journey('ACC-02', `${lang}: Lesson 1 and the six simulators have no step panel and one Finish bar after the simulator`, async () => {
        const page = await openPage(browser, { hash: '#aula-1', lang });
        for (const route of ['#aula-1', '#lab-hash', '#lab-block', '#lab-chain', '#lab-distributed', '#lab-tokens', '#lab-coinbase']) {
          await page.evaluate((h) => { location.hash = h; }, route);
          await settle(page);
          await page.waitForFunction(() => document.querySelector('#lab-mount')?.children.length > 0);
          assert.equal(await page.locator('.lab-class-panel, [data-class-next], [data-class-back], [data-class-counter]').count(), 0, `${route} step panel gone`);
          assert.equal(await page.locator('[data-class-finish-bar]').count(), 1, `${route} one Finish bar`);
          assert.ok(await finishBarAfterSimulator(page), `${route} bar after the simulator`);
          // A guest gets one action: sign in to save, described by the bar's instruction.
          assert.equal(await page.locator('[data-class-signin]').isVisible(), true, `${route} guest sign-in action`);
          assert.equal(await page.locator('[data-class-finish]').isVisible(), false);
          assert.equal(await page.locator('[data-class-diagnostic]').isVisible(), false);
          assert.equal(await page.locator('[data-class-finish-bar] [role="status"]').count(), 1, 'status message kept');
          const shot = route === '#aula-1' || route === '#lab-hash';
          if (shot) {
            for (const width of [375, 1280]) {
              await page.setViewportSize({ width, height: 900 });
              await page.locator('[data-class-finish-bar]').scrollIntoViewIfNeeded();
              await page.screenshot({ path: path.join(shots, `goal22-${route.slice(1)}-finish-${lang}-${width}.png`) });
            }
            await page.setViewportSize({ width: 1280, height: 900 });
          }
        }
        assert.deepEqual(page.errors, []);
        await page.context().close();
      });
    }

    await journey('ACC-02', '?step=<id> links open the class page, and ?step=finish focuses the Finish bar in view', async () => {
      const page = await openPage(browser, { hash: '#lab-chain?step=tamper', lang: 'en' });
      await page.waitForFunction(() => document.querySelector('#lab-mount')?.children.length > 0);
      assert.equal(await page.locator('[data-class-finish-bar]').count(), 1);
      for (const hash of ['#aula-1?step=finish', '#lab-tokens?step=finish']) {
        await page.evaluate((h) => { location.hash = h; }, hash);
        await settle(page);
        await page.waitForFunction(() => document.activeElement?.matches('[data-class-finish-bar]'), null, { timeout: 5000 });
        await page.waitForTimeout(900); // the 700 ms scroll
        const inView = await page.locator('[data-class-finish-bar]').evaluate((el) => {
          const r = el.getBoundingClientRect();
          return r.top >= 0 && r.bottom <= innerHeight;
        });
        assert.ok(inView, `${hash} bar in view`);
        assert.equal(await page.locator('dialog[open]').count(), 0, `${hash}: the first-visit tour stays closed on a finish link`);
      }
      assert.deepEqual(page.errors, []);
      await page.context().close();
    });

    await journey('ACC-03', 'a signed-in learner before the diagnostic sees "Take the diagnostic" in the Finish bar', async () => {
      const page = await openPage(browser, { hash: '#lab-hash?step=finish', lang: 'en', token: await account() });
      await page.waitForSelector('[data-class-diagnostic]', { state: 'visible' });
      assert.equal(await page.locator('[data-class-diagnostic]').getAttribute('href'), '#diagnostico');
      assert.equal(await page.locator('[data-class-signin]').isVisible(), false);
      assert.equal(await page.locator('[data-class-finish]').isVisible(), false);
      await page.context().close();
    });
  }

  // ---------------------------------------------------------------- D. Page changes
  if (wants('D')) {
    // Animations or transitions running inside <main>, apart from the hero background, loading skeletons and the
    // Lab tutorial's illustration (Goal 5 content, not a page change).
    const runningAnimations = (page) => page.evaluate(() => document.getAnimations()
      .map((a) => ({ el: a.effect?.target, name: a.animationName || a.transitionProperty || a.constructor.name }))
      .filter(({ el }) => el && el.closest?.('main') && !el.closest('.home-hero, .motion-skeleton, .lab-tutorial-visual, [class*="lab-tutorial"]'))
      .map(({ el, name }) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} ${name}`));

    await journey('UX-05', 'page changes have no fade or highlight: Lab, Lesson 1, a simulator, Assessments and sign-in', async () => {
      const page = await openPage(browser, { hash: '#inicio', lang: 'en' });
      for (const hash of ['#laboratorio', '#aula-1', '#lab-hash', '#avaliacoes', '#entrar', '#inicio']) {
        await page.evaluate((h) => { location.hash = h; }, hash);
        await settle(page);
        const seen = await runningAnimations(page);
        const highlighted = await page.locator('main .anchor-highlight, main .page-enter, main .page-exit').count();
        assert.deepEqual(seen, [], `${hash} running animations`);
        assert.equal(highlighted, 0, `${hash} highlight or page classes`);
      }
      assert.deepEqual(page.errors, []);
      await page.context().close();
    });

    await journey('UX-03', 'Home <-> Laboratory switches at once and keeps inert, focus, URL and history', async () => {
      const page = await openPage(browser, { hash: '#inicio', lang: 'en' });
      const track = page.locator('.trilho');
      assert.match(await track.evaluate((el) => getComputedStyle(el).transitionDuration), /^0s(, 0s)*$/);
      const before = await page.evaluate(() => history.length);
      await page.locator('#navigation a[href="#laboratorio"]').click();
      await page.waitForFunction(() => document.querySelector('.janela')?.dataset.vista === 'explorar');
      const state = await page.evaluate(() => ({
        hash: location.hash,
        moved: getComputedStyle(document.querySelector('.trilho')).transform,
        homeInert: document.querySelector('.painel[data-vista="inicio"]').inert,
        labInert: document.querySelector('.painel[data-vista="explorar"]').inert,
        focus: document.activeElement?.closest('.painel')?.dataset.vista,
        history: history.length,
      }));
      assert.equal(state.hash, '#laboratorio');
      assert.notEqual(state.moved, 'none', 'track already at the Laboratory panel');
      assert.deepEqual([state.homeInert, state.labInert, state.focus], [true, false, 'explorar']);
      assert.equal(state.history, before + 1, 'one history entry');
      await page.goBack();
      await page.waitForFunction(() => document.querySelector('.janela')?.dataset.vista === 'inicio');
      assert.equal(await page.evaluate(() => location.hash), '#inicio');
      await page.context().close();
    });
  }

  // ---------------------------------------------------------------- E. Profile quiz
  if (wants('E')) {
    for (const lang of ['pt-BR', 'en']) {
      await journey('ACC-01', `${lang}: the profile quiz question has no confidence question and no Pause link`, async () => {
        const value = await account();
        for (const width of [375, 1280]) {
          const page = await openPage(browser, { width, lang, token: value, hash: '#diagnostico' });
          const start = page.locator('[data-diagnostic-start]');
          if (await start.isVisible().catch(() => false)) await start.click();
          await page.waitForSelector('.first-diagnostic .quiz-choice', { timeout: 15000 });
          assert.equal(await page.locator('.first-diagnostic-confidence, .first-diagnostic input[name="confidence"]').count(), 0, 'no confidence question');
          assert.equal(await page.locator('.first-diagnostic a[href="#inicio"].button').count(), 0, 'no Pause link');
          assert.ok(await page.locator('.first-diagnostic button[type="submit"]').count() >= 1, 'Submit kept');
          await page.locator('.first-diagnostic').first().screenshot({ path: path.join(shots, `goal22-profile-quiz-${lang}-${width}.png`) });
          assert.deepEqual(page.errors, []);
          await page.context().close();
        }
      });
    }
  }

  // ---------------------------------------------------------------- F. Footer
  if (wants('F')) {
    for (const lang of ['pt-BR', 'en']) {
      await journey('LAB-03', `${lang}: footer has the logo (no tagline, UX-14), three single-column lists, and a divider row with the copyright and the Brownworth MIT credit`, async () => {
        for (const [width, hash] of [[1280, '#inicio'], [640, '#inicio'], [375, '#aula-1'], [320, '#inicio']]) {
          const page = await openPage(browser, { width, hash, lang });
          const footer = page.locator('#site-footer');
          await footer.scrollIntoViewIfNeeded();
          const info = await footer.evaluate((el) => {
            const rect = (node) => node.getBoundingClientRect();
            const columns = [...el.querySelectorAll('.rodape > *')];
            const groups = [...el.querySelectorAll('.footer-group')].map((group) => {
              const heading = group.querySelector('h2');
              const links = [...group.querySelectorAll('a')];
              return {
                labelled: group.getAttribute('aria-labelledby') === heading?.id,
                lists: group.querySelectorAll('ul').length,
                xs: [...new Set(links.map((a) => Math.round(rect(a).left)))],
                minHeight: Math.min(...links.map((a) => rect(a).height)),
                gaps: links.slice(1).map((a, i) => Math.round(rect(a).top - rect(links[i]).top)),
              };
            });
            const bottom = el.querySelector('.footer-bottom');
            return {
              first: columns[0]?.className,
              tagline: el.querySelector('.footer-tagline')?.textContent.trim(),
              lefts: columns.map((c) => Math.round(rect(c).left)),
              tops: columns.map((c) => Math.round(rect(c).top)),
              groups,
              bottom: bottom?.textContent.replace(/\s+/g, ' ').trim(),
              divider: bottom && getComputedStyle(bottom).borderTopStyle,
              bg: getComputedStyle(el).backgroundColor,
              scroll: document.documentElement.scrollWidth <= innerWidth,
            };
          });
          assert.equal(info.first, 'footer-about', `${width}: logo column first`);
          assert.equal(info.tagline, undefined, 'UX-14: no tagline');
          assert.equal(info.groups.length, 3);
          for (const group of info.groups) {
            assert.ok(group.labelled, 'h2 + aria-labelledby');
            assert.equal(group.lists, 1, 'one list');
            assert.equal(group.xs.length, 1, `${width}: one vertical column of links`);
            // Covers: UX-14 (Goal 23): 44 px on phones, the compact 36 px list from 768 px up.
            const target = width < 768 ? 44 : 36;
            assert.ok(group.minHeight >= target, `${width}: ${target} px link targets (${group.minHeight})`);
            assert.ok(new Set(group.gaps).size <= 1, `${width}: even spacing ${group.gaps}`);
          }
          assert.match(info.bottom, /© 2026 BlockLab/);
          assert.match(info.bottom, /Blockchain Demo.*Anders Brownworth \(MIT\)/);
          assert.equal(info.divider, 'solid', 'thin divider above the bottom row');
          assert.notEqual(info.bg, 'rgba(0, 0, 0, 0)', 'dark footer background');
          assert.ok(info.scroll, `${width}: no sideways scroll`);
          if (width < 640) assert.equal(new Set(info.lefts).size, 1, `${width}: columns stacked`);
          if (width >= 1024) assert.equal(new Set(info.tops).size, 1, `${width}: four columns on one row`);
          if (width === 1280 || width === 375) {
            await footer.screenshot({ path: path.join(shots, `goal22-footer-${lang}-${width}.png`) });
          }
          await page.context().close();
        }
      });
    }

    await journey('PLT-06', 'footer links show a visible focus outline from the keyboard', async () => {
      const page = await openPage(browser, { lang: 'en' });
      await page.locator('#privacy-link').focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      const outline = await page.evaluate(() => [document.activeElement.id, getComputedStyle(document.activeElement).outlineStyle]);
      assert.deepEqual(outline, ['privacy-link', 'solid']);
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
  fs.writeFileSync(path.join(shots, 'goal22-results.json'), JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
})();
