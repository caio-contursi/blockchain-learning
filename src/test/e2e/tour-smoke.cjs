const assert = require('node:assert/strict');
require('node:fs').mkdirSync('target/e2e', { recursive: true });
const path = require('node:path');
const modules = path.join(__dirname, 'node_modules');
const { chromium } = require(path.join(modules, 'playwright-core'));
const axe = require.resolve(path.join(modules, 'axe-core'));
const base = 'http://localhost:8080';

const labs = ['hash', 'block', 'chain', 'distributed', 'tokens', 'coinbase'];

async function run(browser, touch) {
  const context = await browser.newContext({
    viewport: { width: touch ? 375 : 1280, height: touch ? 667 : 900 },
    hasTouch: touch, isMobile: touch, locale: touch ? 'en' : 'pt-BR',
    colorScheme: touch ? 'dark' : 'light', reducedMotion: touch ? 'reduce' : 'no-preference',
  });
  await context.addInitScript(() => {
    window.tourScroll = [];
    const nativeScroll = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (options) {
      if (this.classList.contains('lab-tour-highlight')) window.tourScroll.push(options.behavior);
      nativeScroll.call(this, options);
    };
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const dialog = page.getByRole('dialog');
  const highlight = page.locator('.lab-tour-highlight');
  const replay = page.locator('[data-lab-tour-replay]');
  const next = page.locator('[data-lab-tour-next]');
  const back = page.locator('[data-lab-tour-back]');
  const close = page.locator('[data-lab-tour-close]');
  const title = dialog.locator('h2');
  const activate = (button) => touch ? button.tap() : button.click();

  async function checkStep(index) {
    const status = page.locator('[data-lab-tour-status]');
    assert.equal(await status.textContent(), touch ? `Tour step ${index} of 4` : `Etapa ${index} de 4 do tour`);
    assert.equal(await highlight.count(), 1);
    assert.equal(await title.evaluate((node) => node === document.activeElement), true);
    const id = await highlight.getAttribute('aria-describedby');
    assert.equal(await title.textContent(), await page.locator(`[data-explain][aria-describedby="${id}"]`).getAttribute('data-explain-label'));
    const descriptions = await page.locator(`#${id}-popover .lab-explain-part`).allTextContents();
    assert.deepEqual(await dialog.locator('.lab-explain-part').allTextContents(), descriptions);
    await page.waitForFunction(() => {
      const target = document.querySelector('.lab-tour-highlight').getBoundingClientRect();
      const popup = document.querySelector('.lab-tour-dialog').getBoundingClientRect();
      return target.top >= 0 && target.bottom <= popup.top + 2 && target.left < innerWidth && target.right > 0;
    });
  }

  for (const lab of labs) {
    await page.goto(`${base}/#lab-${lab}`);
    await dialog.waitFor({ state: 'visible' });
    await checkStep(1);
    assert.equal(await back.isVisible(), false);
    await close.focus();
    await page.keyboard.press('Shift+Tab');
    assert.equal(await next.evaluate((node) => node === document.activeElement), true);
    await page.keyboard.press('Tab');
    assert.equal(await close.evaluate((node) => node === document.activeElement), true);
    await activate(next);
    await checkStep(2);
    await activate(back);
    await checkStep(1);
    await activate(next);
    await checkStep(2);
    await activate(next);
    await checkStep(3);
    await activate(next);
    await checkStep(4);
    if (lab === 'block') {
      await page.screenshot({ path: `target/e2e/tour-${touch ? '375' : '1280'}.png` });
      await page.addScriptTag({ path: axe });
      const result = await page.evaluate(() => window.axe.run('.lab-tour-dialog', {
        runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'],
      }));
      assert.deepEqual(result.violations.map(({ id }) => id), []);
    }
    await activate(next);
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement.matches('[data-lab-tour-replay]'));
    assert.equal(await highlight.count(), 0);
    assert.equal(await page.evaluate((lab) => localStorage.getItem(`blocolab.tour.lab-${lab}`), lab), 'seen');
    assert.ok(await page.evaluate((touch) => window.tourScroll.every((value) => value === (touch ? 'instant' : 'smooth')), touch));
    await page.reload();
    await replay.waitFor();
    assert.equal(await dialog.isVisible(), false);
    await activate(replay);
    await checkStep(1);
    if (touch) await activate(close);
    else await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement.matches('[data-lab-tour-replay]'));
    console.log(`${lab}: ${touch ? 'EN touch reduced motion' : 'PT-BR keyboard'} first visit, four spotlights, focus trap, persistence and replay passed`);
  }
  assert.deepEqual(errors, []);
  await context.close();
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await run(browser, false);
    await run(browser, true);
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
