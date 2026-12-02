const assert = require('node:assert/strict');
require('node:fs').mkdirSync('target/e2e', { recursive: true });
const { chromium } = require(__dirname + '/node_modules/playwright-core');
const base = 'http://localhost:8080';

async function open(page, lab) {
  await page.goto(`${base}/#lab-${lab}`);
  await page.locator('#lab-mount .lab-layout').waitFor();
}

async function help(page, control, touch) {
  const id = await control.getAttribute('aria-describedby');
  const button = page.locator(`button[data-explain][aria-describedby="${id}"]`);
  await button.scrollIntoViewIfNeeded();
  if (touch) await button.tap();
  else await button.focus();
  const popup = page.locator(`#${id}-popover`);
  await popup.waitFor({ state: 'visible' });
  assert.match(await popup.textContent(), touch ? /What to watch/ : /O que observar/);
  if (touch) await page.touchscreen.tap(1, 1);
  else await page.keyboard.press('Escape');
}

async function chain(page, touch) {
  await open(page, 'chain');
  const cards = page.locator('#rea-chain-track article');
  await cards.nth(4).waitFor();
  const edit = 'Preserve this sample edit with undo';
  await cards.last().locator('textarea').fill(edit);
  const remove = page.locator('#rea-chain-remove-last');
  const undo = page.locator('#rea-chain-undo-remove');
  await help(page, remove, touch);
  await help(page, undo, touch);
  assert.equal(await remove.evaluate((button) => {
    button.click();
    return document.querySelectorAll('#rea-chain-track article').length;
  }), 4);
  assert.equal(await undo.evaluate((button) => {
    button.click();
    return document.querySelector('#rea-chain-track article:last-child textarea').value;
  }), edit);
  await page.locator('#rea-chain-status.is-invalid').waitFor();
  await page.locator('#rea-chain-reset').click();
  await page.locator('#rea-chain-status.is-valid').waitFor();
}

async function distributed(page, touch) {
  await open(page, 'distributed');
  const peerTabs = page.getByRole('tab');
  await peerTabs.nth(2).waitFor();
  const add = page.locator('#net-add-peer');
  const remove = page.locator('#net-remove-peer');
  const undo = page.locator('#net-undo-peer');
  for (const control of [add, remove, undo]) await help(page, control, touch);
  assert.equal(await remove.isDisabled(), true);
  const clickAndCount = (button) => {
    button.click();
    return document.querySelectorAll('#net-peer-tabs [role="tab"]').length;
  };
  assert.equal(await add.evaluate(clickAndCount), 4);
  assert.equal(await add.evaluate(clickAndCount), 5);
  assert.equal(await add.isDisabled(), true);
  await page.waitForFunction(() => document.querySelector('#net-consensus-badge').textContent.includes('5/5'));
  await peerTabs.nth(4).click();
  const data = page.locator('#net-data-0');
  const edited = 'Fictional record in Peer E';
  await data.fill(edited);
  await page.waitForFunction(() => document.querySelector('#net-consensus-badge').textContent.includes('4/5'));
  assert.equal(await remove.evaluate(clickAndCount), 4);
  assert.equal(await undo.evaluate(clickAndCount), 5);
  assert.equal(await peerTabs.nth(4).getAttribute('aria-selected'), 'true');
  assert.equal(await data.inputValue(), edited);
  await page.waitForFunction(() => document.querySelector('#net-consensus-badge').textContent.includes('4/5'));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.locator('#net-reset-all').click();
  assert.equal(await peerTabs.count(), 3);
  await page.waitForFunction(() => document.querySelector('#net-consensus-badge').textContent.includes('3/3'));
}

async function ledger(page, lab, touch) {
  await open(page, lab);
  const card = page.locator('.rea-block-card').first();
  await card.waitFor();
  const undo = page.locator('#net-undo-item');
  const rows = card.locator('.tx-row');
  const initial = await rows.count();
  const add = card.locator('[data-role="tx-add"]');
  assert.equal(await add.evaluate((button) => {
    const block = button.closest('.rea-block-card');
    button.click();
    return document.querySelector(`[data-bidx="${block.dataset.bidx}"]`).querySelectorAll('.tx-row').length;
  }), initial + 1);
  const row = rows.nth(initial);
  const amount = row.locator('[data-role="tx-amount"]');
  await amount.fill('6.75');
  await row.locator('[data-role="tx-remove"]').click();
  assert.equal(await rows.count(), initial);
  await help(page, undo, touch);
  await undo.click();
  assert.equal(await amount.inputValue(), '6.75');
  if (lab === 'coinbase') {
    const rewardCard = page.locator('.rea-block-card').filter({ has: page.locator('[data-role="cb-remove"]') }).first();
    const blockIndex = await rewardCard.getAttribute('data-bidx');
    const stableCard = page.locator(`[data-bidx="${blockIndex}"]`);
    const reward = stableCard.locator('[data-role="cb-amount"]');
    await reward.fill('123.45');
    const remove = stableCard.locator('[data-role="cb-remove"]');
    await help(page, remove, touch);
    await remove.click();
    const addReward = stableCard.locator('[data-role="cb-add"]');
    assert.equal(await addReward.count(), 1);
    await help(page, addReward, touch);
    await undo.click();
    assert.equal(await reward.inputValue(), '123.45');
    await remove.click();
    await addReward.click();
    assert.equal(Number(await reward.inputValue()), 10);
    assert.equal(await undo.isDisabled(), true);
  }
  await page.locator('#net-reset-all').click();
  assert.equal(await rows.count(), initial);
}

async function run(browser, touch) {
  const context = await browser.newContext({
    viewport: { width: touch ? 375 : 1280, height: 830 }, hasTouch: touch, isMobile: touch,
    locale: touch ? 'en' : 'pt-BR', colorScheme: touch ? 'dark' : 'light',
  });
  await context.addInitScript(() => { for (const lab of ['hash','block','chain','distributed','tokens','coinbase']) localStorage.setItem('blocolab.tour.lab-' + lab, 'seen'); });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('dialog', (dialog) => { errors.push(dialog.type()); void dialog.dismiss(); });
  page.on('response', (response) => {
    if (response.url().includes('/api/rea/') && response.status() >= 400) errors.push(`REA ${response.status()}`);
  });
  await chain(page, touch);
  await distributed(page, touch);
  await ledger(page, 'tokens', touch);
  await ledger(page, 'coinbase', touch);
  assert.deepEqual(errors, []);
  console.log(`${touch ? '375px EN dark touch' : '1280px PT-BR light'}: instant block and peer changes, strict majority from 3–5, transfer and reward undo, reset and bilingual help passed`);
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
