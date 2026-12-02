const assert = require('node:assert/strict');
require('node:fs').mkdirSync('target/e2e', { recursive: true });
const path = require('node:path');
const modules = path.join(__dirname, 'node_modules');
const { chromium } = require(path.join(modules, 'playwright-core'));
const axe = require.resolve(path.join(modules, 'axe-core'));
const base = 'http://localhost:8080';

async function inspectPairs(page, english) {
  const controls = '#lab-mount :is(button,textarea,input,select):not([data-explain]), #complete-lab, #lab-mount :is(article, span, h2, .ledger-warning)[aria-describedby]';
  const ids = await page.locator(controls).evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-describedby')));
  assert.ok(ids.every(Boolean), 'All workshop controls have a description');
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(await page.locator('[data-explain]').count(), ids.length);
  const helps = await page.locator('[data-explain]').evaluateAll((nodes) => nodes.map((node) => {
    const id = node.getAttribute('aria-describedby');
    return { id, label: node.getAttribute('aria-label'), count: document.querySelectorAll('#' + id).length, lang: node.closest('[lang]').lang };
  }));
  const exercised = new Set();
  for (const help of helps) {
    assert.ok(ids.includes(help.id));
    assert.equal(help.count, 1);
    assert.equal(help.lang, english ? 'en' : 'pt-BR');
    assert.doesNotMatch(help.label, /\{\w+\}/);
    const key = help.id.replace(/(-\d+)+$/, '');
    if (exercised.has(key)) continue;
    exercised.add(key);
    await openHelp(page, help.id, english);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.addScriptTag({ path: axe });
  const result = await page.evaluate(() => window.axe.run('.lab-explain', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }));
  assert.deepEqual(result.violations.map(({ id }) => id), []);
  console.log(`Checked ${ids.length} pairs and opened all ${exercised.size} explanation types in ${english ? 'EN touch' : 'PT-BR keyboard'}`);
}

async function openHelp(page, id, touch) {
  const help = page.locator(`[data-explain][aria-describedby="${id}"]`);
  await help.scrollIntoViewIfNeeded();
  if (touch) await help.tap();
  else await help.focus();
  const popup = page.locator(`#${id}-popover`);
  await popup.waitFor({ state: 'visible' });
  const rect = await popup.boundingBox();
  const { width, height } = page.viewportSize();
  assert.ok(rect.width <= 280 && rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= width && rect.y + rect.height <= height, JSON.stringify(rect));
  assert.match(await popup.textContent(), touch ? /What it does.*What to watch/s : /O que faz.*O que observar/s);
  if (touch) await page.touchscreen.tap(1, 1);
  else await page.keyboard.press('Escape');
}

async function tokens(page, touch) {
  await page.goto(base + '/#lab-tokens');
  await page.mouse.move(0, 0);
  const card = page.locator('.rea-block-card').first();
  await card.waitFor();
  const row = card.locator('.tx-row');
  const initial = await row.count();
  await card.locator('[data-role="tx-add"]').click();
  await row.nth(initial).waitFor();
  const added = row.nth(initial);
  const amount = added.locator('[data-role="tx-amount"]');
  assert.equal(Number(await amount.inputValue()), 5);
  await amount.fill('12.50');
  const recipient = added.locator('[data-role="tx-to"]');
  const alternative = await recipient.locator('option').evaluateAll((options) => options.find((option) => !option.selected).value);
  await recipient.selectOption(alternative);
  assert.equal(await recipient.inputValue(), alternative);
  const remove = added.locator('[data-role="tx-remove"]');
  assert.match(await remove.getAttribute('aria-label'), /Remover transação \d+ do bloco \d+/);
  await inspectPairs(page, touch);
  await remove.click();
  await added.waitFor({ state: 'detached' });
  assert.equal(await row.count(), initial);
  await page.locator('#net-reset-all').click();
  await page.waitForFunction(() => document.querySelector('#net-consensus-badge').textContent.includes('3/3'));
}

async function coinbase(page, touch) {
  await page.goto(base + '/#lab-coinbase');
  await page.mouse.move(0, 0);
  const reward = page.locator('[data-role="cb-amount"]').first();
  await reward.waitFor();
  const original = await reward.inputValue();
  const activeCard = page.locator('.rea-block-card').filter({ has: page.locator('[data-role="cb-amount"]') }).first();
  const rewardHash = await activeCard.locator('[data-role="hash"]').textContent();
  await reward.fill('234.56');
  await page.waitForFunction((hash) => document.querySelector('.rea-block-card:has([data-role="cb-amount"]) [data-role="hash"]').textContent !== hash, rewardHash);
  assert.equal(await reward.evaluate((node) => document.activeElement === node), true);
  const amount = page.locator('[data-role="tx-amount"]').first();
  await amount.fill('123456.78');
  const warning = page.locator('.ledger-warning').first();
  await warning.waitFor();
  assert.ok(await page.locator('.balance-chip.is-negative').count() > 0);
  await inspectPairs(page, touch);
  const warningDescription = await warning.getAttribute('aria-describedby');
  await openHelp(page, warningDescription, touch);
  await page.locator('#net-mine-peer').click();
  await page.waitForFunction(() => !document.querySelector('#net-mine-peer')?.disabled);
  assert.ok(await warning.isVisible(), 'An overdraft survives proof of work');
  await page.locator('#net-reset-all').click();
  await warning.waitFor({ state: 'detached' });
  assert.equal(await reward.inputValue(), original);
}

async function run(browser, touch) {
  const context = await browser.newContext({
    viewport: { width: touch ? 375 : 1280, height: 800 }, isMobile: touch, hasTouch: touch,
    locale: touch ? 'en' : 'pt-BR', colorScheme: touch ? 'dark' : 'light',
  });
  await context.addInitScript(() => { for (const lab of ['hash','block','chain','distributed','tokens','coinbase']) localStorage.setItem('blocolab.tour.lab-' + lab, 'seen'); });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await tokens(page, touch);
  await coinbase(page, touch);
  assert.deepEqual(errors, []);
  console.log('Transfer add/edit/remove, fictional reward edit, overdraft, mining and restore passed');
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
