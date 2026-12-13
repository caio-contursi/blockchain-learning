const assert = require('node:assert/strict');
require('node:fs').mkdirSync('target/e2e', { recursive: true });
const path = require('node:path');
const { chromium } = require(path.join(__dirname, 'node_modules/playwright-core'));
const axe = require.resolve(path.join(__dirname, 'node_modules/axe-core'));

const base = 'http://localhost:8080';

async function run(browser, mobile, english) {
  const width = mobile ? 375 : 1280;
  const height = mobile ? 667 : 800;
  const context = await browser.newContext({
    viewport: { width, height }, hasTouch: mobile, isMobile: mobile,
    locale: english ? 'en' : 'pt-BR', colorScheme: english ? 'dark' : 'light',
  });
  await context.addInitScript(() => { for (const lab of ['hash','block','chain','distributed','tokens','coinbase']) localStorage.setItem('blocolab.tour.lab-' + lab, 'seen'); });
  const page = await context.newPage();
  const failures = [];
  page.on('pageerror', (error) => failures.push(error.message));
  await page.goto(`${base}/#lab-hash`);
  await page.waitForFunction((lang) => document.documentElement.lang === lang, english ? 'en' : 'pt-BR');

  const help = page.locator('[data-explain][aria-describedby="lab-explain-hashSaveReference"]');
  const save = page.locator('[data-action="save-ref"]');
  const popup = page.locator('#lab-explain-hashSaveReference-popover');
  await help.waitFor({ state: 'visible' });
  const phrase = english ? 'Saves the current text' : 'Guarda o texto atual';
  const descriptionId = await save.getAttribute('aria-describedby');
  assert.match(await page.locator(`#${descriptionId}`).textContent(), new RegExp(phrase));
  assert.ok((await help.boundingBox()).width >= 44);

  async function expectOpen() {
    await popup.waitFor({ state: 'visible' });
    assert.equal(await help.getAttribute('aria-expanded'), 'true');
    assert.match(await popup.textContent(), new RegExp(phrase));
    const r = await popup.boundingBox();
    assert.ok(r.width <= 280 && r.x >= 0 && r.y >= 0 && r.x + r.width <= width && r.y + r.height <= height, JSON.stringify(r));
  }

  async function expectClosed() {
    await popup.waitFor({ state: 'hidden' });
    assert.equal(await help.getAttribute('aria-expanded'), 'false');
  }

  if (mobile) {
    await help.tap();
    await expectOpen();
    await page.locator('#rea-hash-input').tap();
    await expectClosed();
  } else {
    await help.hover();
    await expectOpen();
    await popup.hover();
    await expectOpen();
    await page.mouse.move(5, 5);
    await expectClosed();
    await save.focus();
    await page.keyboard.press('Tab');
    assert.equal(await help.evaluate((node) => document.activeElement === node), true);
    await expectOpen();
    await page.keyboard.press('Escape');
    await expectClosed();
    assert.equal(await help.evaluate((node) => document.activeElement === node), true);
    await page.keyboard.press('Enter');
    await expectOpen();
    await page.keyboard.press('Tab');
    await expectClosed();

    await help.evaluate((node) => {
      Object.assign(node.parentElement.style, {
        position: 'fixed', right: '4px', bottom: '4px', zIndex: '10',
      });
    });
    await help.hover();
    await expectOpen();
    assert.ok((await popup.boundingBox()).y < (await help.boundingBox()).y);
    await help.evaluate((node) => node.parentElement.removeAttribute('style'));
    await page.keyboard.press('Escape');
  }

  await page.waitForFunction(() => /^[0-9a-f]{64}$/.test(document.querySelector('#rea-hash-output')?.textContent));
  await save.click();
  assert.match(await page.locator('#rea-hash-ref').textContent(), /^[0-9a-f]{64}$/);
  await page.addScriptTag({ path: axe });
  await help.focus();
  await expectOpen();
  const violations = await page.evaluate(() => window.axe.run('.lab-explain-control', {
    runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'],
  }));
  assert.deepEqual(violations.violations.map(({ id }) => id), []);
  await page.goto(`${base}/#laboratorio`);
  // Goal 21: Home and the Laboratory share one track; wait for the active (non-inert) panel's heading.
  await page.locator('#main .painel:not([inert]) h1').first().waitFor({ state: 'visible' });
  assert.equal(await page.locator(':popover-open').count(), 0);
  assert.deepEqual(failures, []);
  await context.close();
  console.log(`${width}px ${english ? 'EN dark' : 'PT-BR light'} ${mobile ? 'touch and bounds' : 'hover, keyboard and flip'} passed`);
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await run(browser, false, false);
    await run(browser, true, true);
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
