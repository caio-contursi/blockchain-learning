const assert = require('node:assert/strict');
require('node:fs').mkdirSync('target/e2e', { recursive: true });
const path = require('node:path');
const modules = path.join(__dirname, 'node_modules');
const { chromium } = require(path.join(modules, 'playwright-core'));
const axe = require.resolve(path.join(modules, 'axe-core'));
const url = 'http://localhost:8080/#laboratorio';

async function run(browser, options) {
  const { locale, width, reducedMotion, colorScheme } = options;
  const context = await browser.newContext({ viewport: { width, height: 850 }, locale, reducedMotion, colorScheme });
  await context.addInitScript(() => {
    window.tutorialFocusChanges = [];
    document.addEventListener('focusin', (event) => {
      if (event.target.matches('.lab-tutorial-step')) window.tutorialFocusChanges.push(event.target.textContent);
    });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url);
  const english = locale === 'en';
  const tutorial = page.locator('#lab-tutorial');
  const summary = tutorial.locator('summary');
  const heading = tutorial.locator('h3');
  const status = page.locator('[data-lab-tutorial-status]');
  const dots = tutorial.locator('.lab-tutorial-dots button');
  const actions = tutorial.locator('.lab-tutorial-actions');
  const skip = actions.getByRole('button', { name: english ? 'Skip' : 'Pular', exact: true });
  const next = actions.getByRole('button', { name: english ? 'Next' : 'Avançar', exact: true });
  const back = actions.getByRole('button', { name: english ? 'Back' : 'Voltar', exact: true });
  const finish = actions.getByRole('button', { name: english ? 'Finish' : 'Concluir', exact: true });

  async function step(index, focused = true) {
    await heading.waitFor({ state: 'visible' });
    const animation = await tutorial.locator('.lab-tutorial-visual .icon').evaluateAll((icons) =>
      icons.some((node) => getComputedStyle(node).animationName !== 'none'));
    assert.equal(animation, reducedMotion === 'no-preference');
    assert.equal(await dots.nth(index - 1).getAttribute('aria-current'), 'step');
    if (focused) {
      assert.equal(await heading.evaluate((node) => node === document.activeElement), true);
      assert.equal(await status.textContent(), english ? `Step ${index} of 4` : `Etapa ${index} de 4`);
    }
  }

  await step(1, false);
  const firstTitle = await heading.textContent();
  await next.focus();
  await page.keyboard.press('Enter');
  await step(2);
  await back.click();
  await step(1);
  await dots.nth(2).click();
  await step(3);
  await next.click();
  await step(4);
  await page.addScriptTag({ path: axe });
  const result = await page.evaluate(() => window.axe.run('.lab-tutorial', {
    runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'],
  }));
  assert.deepEqual(result.violations.map(({ id }) => id), []);
  assert.equal(await page.evaluate(() => window.tutorialFocusChanges.length), 4);
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(horizontalOverflow, false);
  await page.screenshot({ path: `target/e2e/tutorial-${width}.png` });

  await skip.click();
  assert.equal(await tutorial.evaluate((node) => node.open), false);
  assert.equal(await summary.evaluate((node) => node === document.activeElement), true);
  assert.equal(await status.textContent(), english ? 'Tutorial skipped.' : 'Tutorial pulado.');
  assert.equal(await page.evaluate(() => localStorage.getItem('blocolab.labTutorial')), 'skipped');
  await page.reload();
  await summary.waitFor({ state: 'visible' });
  assert.equal(await tutorial.evaluate((node) => node.open), false);
  assert.match(await summary.textContent(), english ? /View tutorial/ : /Ver tutorial/);
  await summary.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement.matches('.lab-tutorial-step'));
  await step(1);
  assert.equal(await heading.textContent(), firstTitle);
  await dots.nth(3).click();
  await finish.click();
  assert.equal(await page.evaluate(() => localStorage.getItem('blocolab.labTutorial')), 'done');
  assert.equal(await status.textContent(), english ? 'Tutorial completed.' : 'Tutorial concluído.');
  await page.reload();
  await summary.waitFor({ state: 'visible' });
  assert.equal(await tutorial.evaluate((node) => node.open), false);
  assert.equal(await page.locator('[data-lab-progress]').count(), 7);
  assert.deepEqual(errors, []);

  await context.close();
  console.log(`${width}px ${locale} ${colorScheme} ${reducedMotion}: navigation, focus, announcements, skip, replay, completion, bounds and axe passed`);
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await run(browser, { width: 1280, locale: 'pt-BR', colorScheme: 'light', reducedMotion: 'no-preference' });
    await run(browser, { width: 375, locale: 'en', colorScheme: 'dark', reducedMotion: 'reduce' });
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
