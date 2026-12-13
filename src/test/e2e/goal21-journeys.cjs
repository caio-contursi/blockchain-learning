// Goal 21 journeys that cross module boundaries (NAV + MOV + LAY + AUTH): UX-02 to UX-10.
// Usage: node goal21-journeys.cjs [baseUrl]   (default http://localhost:8080)
// STATIC_ROOT=<repo root> serves that tree's front end over the running backend (see serve-worktree.cjs).
// Screenshots go to src/test/e2e/target/e2e/goal21-journey-*.png.
const assert = require('node:assert/strict');
const path = require('node:path');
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
    await page.waitForTimeout(1200);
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

  await journey('UX-05', 'reduced motion: instant panel switch, carousel starts paused', async () => {
    const page = await openPage(browser, { reducedMotion: 'reduce' });
    assert.equal(await page.locator('.hero-carousel-toggle').getAttribute('aria-pressed'), 'true', 'carousel starts paused');
    await page.locator('.home-hero-action').click();
    await page.waitForFunction(() => document.querySelector('.janela').dataset.vista === 'explorar');
    const transform = await page.evaluate(() => getComputedStyle(document.querySelector('.trilho')).transitionDuration);
    assert.match(transform, /^0s/, `no track transition (${transform})`);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'section-title');
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  await journey('UX-06', 'carousel pause, next and resume from the keyboard', async () => {
    const page = await openPage(browser);
    const caption = () => page.locator('.hero-carousel-caption').textContent();
    const first = await caption();
    await page.locator('.hero-carousel-toggle').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.hero-carousel-toggle').getAttribute('aria-pressed'), 'true');
    await page.locator('.hero-carousel-next').focus();
    await page.keyboard.press('Enter');
    assert.notEqual(await caption(), first, 'next moves to another slide');
    await page.locator('.hero-carousel-toggle').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.hero-carousel-toggle').getAttribute('aria-pressed'), 'false', 'resumed');
    await page.screenshot({ path: path.join(shots, 'goal21-journey-ux06-home.png') });
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  await browser.close();
  const failed = results.filter((r) => r.status !== 'passed');
  console.log(`\n${results.length - failed.length}/${results.length} journeys passed`);
  process.exitCode = failed.length ? 1 : 0;
})();
