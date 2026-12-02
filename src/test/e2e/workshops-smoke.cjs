const assert = require('node:assert/strict');
require('node:fs').mkdirSync('target/e2e', { recursive: true });
const path = require('node:path');
const modules = path.join(__dirname, 'node_modules');
const { chromium } = require(path.join(modules, 'playwright-core'));
const axe = require.resolve(path.join(modules, 'axe-core'));
const base = 'http://localhost:8080';

async function checkControls(page, touch, locale, lab, count) {
  await page.goto(`${base}/#lab-${lab}`);
  await page.mouse.move(0, 0);
  const container = page.locator('#lab-mount');
  await container.locator('.lab-layout').waitFor({ state: 'visible' });
  assert.equal(await container.getAttribute('lang'), 'pt-BR');
  const controls = page.locator('#lab-mount :is(button,textarea,input,select,summary):not([data-explain]), #complete-lab, #rea-block-badge');
  assert.equal(await controls.count(), count);
  const descriptions = new Set();
  for (const control of await controls.all()) {
    const id = await control.getAttribute('aria-describedby');
    assert.ok(id && !descriptions.has(id), `Duplicate or missing description: ${id}`);
    descriptions.add(id);
    const description = page.locator(`#${id}`);
    assert.match(await description.textContent(), locale === 'en' ? /What it does.*What to watch/s : /O que faz.*O que observar/s);
    const help = page.locator(`[data-explain][aria-describedby="${id}"]`);
    assert.equal(await help.evaluate((node) => node.closest('[lang]').lang), locale);
    if (touch) {
      await help.tap();
    } else {
      await help.focus();
    }
    const popup = page.locator(`#${id}-popover`);
    await popup.waitFor({ state: 'visible' });
    const rect = await popup.boundingBox();
    const { width, height } = page.viewportSize();
    assert.ok(rect.width <= 280 && rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= width && rect.y + rect.height <= height, JSON.stringify(rect));
    if (touch) {
      await page.touchscreen.tap(1, 1);
    } else {
      await page.keyboard.press('Escape');
    }
    assert.equal(await help.getAttribute('aria-expanded'), 'false');
  }
  assert.equal(await page.locator('[data-explain]').count(), count);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.addScriptTag({ path: axe });
  const violations = await page.evaluate(() => window.axe.run('.lab-explain', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }));
  assert.deepEqual(violations.violations.map(({ id }) => id), []);
}

async function exerciseHash(page) {
  const input = page.locator('#rea-hash-input');
  const output = page.locator('#rea-hash-output');
  const notice = page.locator('#rea-hash-notice');
  const click = (action) => page.locator(`[data-action="${action}"]`).click();
  await page.waitForFunction(() => /^[0-9a-f]{64}$/.test(document.querySelector('#rea-hash-output')?.textContent));
  const initial = await output.textContent();
  await click('save-ref');
  await click('mutate');
  await page.waitForFunction((initial) => document.querySelector('#rea-hash-output')?.textContent !== initial, initial);
  await click('restore-ref');
  await page.waitForFunction((initial) => document.querySelector('#rea-hash-output')?.textContent === initial, initial);
  await click('copy-hash');
  assert.equal(await page.evaluate(() => window.clipboardText), initial);
  await page.evaluate(() => { window.clipboardText = 'Synthetic copied text'; });
  await click('paste-text');
  assert.equal(await input.inputValue(), 'Synthetic copied text');
  await page.evaluate(() => { window.clipboardBlocked = true; });
  await click('paste-text');
  assert.match(await notice.textContent(), /Não foi possível ler/);
  await click('clear-empty');
  await page.waitForFunction(() => document.querySelector('#rea-hash-output')?.textContent.startsWith('e3b0c442'));
}

async function exerciseBlock(page) {
  const difficulty = page.locator('#rea-block-diff');
  const nonce = page.locator('#rea-block-nonce');
  const serialized = page.locator('#rea-block-serialized');
  const hash = page.locator('#rea-block-hash');
  await page.waitForFunction(() => /^[0-9a-f]{64}$/.test(document.querySelector('#rea-block-hash')?.textContent));
  const initialHash = await hash.textContent();
  const initialNonce = Number(await nonce.inputValue());
  await page.locator('#rea-block-step-nonce').click();
  assert.equal(Number(await nonce.inputValue()), initialNonce + 1);
  await page.waitForFunction((initial) => document.querySelector('#rea-block-hash')?.textContent !== initial, initialHash);
  await page.locator('.lab-details > summary').click();
  assert.ok(await serialized.isVisible());
  await difficulty.selectOption('2');
  await page.locator('#rea-block-mine-btn').click();
  await page.waitForFunction(() => document.querySelector('#rea-block-telemetry')?.textContent.startsWith('Mineração concluída'));
  assert.match(await hash.textContent(), /^00/);
  await page.locator('#rea-block-reset-btn').click();
  assert.equal(await hash.textContent(), initialHash);
  assert.equal(await difficulty.inputValue(), '4');
  await page.locator('#complete-lab').click();
  assert.equal(await page.locator('#complete-lab').getAttribute('aria-disabled'), 'true');
}

async function run(browser, locale, touch) {
  const viewport = { width: touch ? 375 : 1280, height: touch ? 667 : 830 };
  const context = await browser.newContext({ locale, hasTouch: touch, isMobile: touch, colorScheme: touch ? 'dark' : 'light', viewport });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => { window.clipboardText = text; },
        readText: async () => {
          if (window.clipboardBlocked) throw new DOMException('Permission denied', 'NotAllowedError');
          return window.clipboardText;
        },
      },
    });
  });
  await context.addInitScript(() => { for (const lab of ['hash','block','chain','distributed','tokens','coinbase']) localStorage.setItem('blocolab.tour.lab-' + lab, 'seen'); });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await checkControls(page, touch, locale, 'hash', 8);
  await exerciseHash(page);
  await checkControls(page, touch, locale, 'block', 10);
  await exerciseBlock(page);
  assert.deepEqual(errors, []);
  console.log(`${locale} ${viewport.width}px: all 18 controls and indicators, descriptions and popovers, Hash/clipboard and Block/PoW actions passed`);
  await context.close();
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await run(browser, 'pt-BR', false);
    await run(browser, 'en', true);
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
