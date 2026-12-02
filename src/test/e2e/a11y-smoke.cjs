// Task #55 checklist: keyboard reach + visible focus, accessible descriptions (AX tree),
require('node:fs').mkdirSync('target/e2e', { recursive: true });
// 375px overflow and touch targets, explanation contrast in light and dark, for all six workshops.
const assert = require('node:assert/strict');
const path = require('node:path');
const modules = path.join(__dirname, 'node_modules');
const { chromium } = require(path.join(modules, 'playwright-core'));
const base = 'http://localhost:8080';
const labs = ['hash', 'block', 'chain', 'distributed', 'tokens', 'coinbase'];
const TABBABLE = 'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), summary, a[href], [tabindex="0"]';

async function keyboardReach(page) {
  // Every visible tabbable element in the workshop page must be reached by Tab and show a focus indicator.
  const expected = await page.evaluate((sel) => Array.from(document.querySelectorAll(`#main ${sel}`))
    .filter((el) => el.tabIndex >= 0 && el.checkVisibility() && !el.closest('dialog:not([open]), [inert]'))
    .map((el, i) => { el.dataset.a11yId = String(i); return String(i); }), TABBABLE);
  await page.evaluate(() => { document.activeElement?.blur(); document.querySelector('.skip-link').focus(); });
  const reached = new Set();
  const noIndicator = [];
  for (let i = 0; i < expected.length + 40 && reached.size < expected.length; i += 1) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      const s = getComputedStyle(el);
      const visible = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none';
      return { id: el.dataset.a11yId, visible, html: el.outerHTML.slice(0, 90) };
    });
    if (info.id === undefined) continue;
    reached.add(info.id);
    if (!info.visible) noIndicator.push(info.html);
  }
  const missing = expected.filter((id) => !reached.has(id));
  const missingHtml = await page.evaluate((ids) => ids.map((id) => document.querySelector(`[data-a11y-id="${id}"]`).outerHTML.slice(0, 90)), missing);
  assert.deepEqual(missingHtml, [], 'unreachable by Tab');
  assert.deepEqual(noIndicator, [], 'no visible focus indicator');
  return expected.length;
}

async function descriptions(page, cdp) {
  // What a screen reader gets: the computed accessible description of each explained control.
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '#main [aria-describedby^="lab-explain-"]:not([data-explain])' });
  const bad = [];
  const { nodes: tree } = await cdp.send('Accessibility.getFullAXTree');
  const byBackend = new Map(tree.map((n) => [n.backendDOMNodeId, n]));
  for (const nodeId of nodeIds) {
    const { node } = await cdp.send('DOM.describeNode', { nodeId });
    const nodes = [byBackend.get(node.backendNodeId) || {}];
    const attrs = Object.fromEntries((node.attributes || []).reduce((pairs, v, i, a) => (i % 2 ? pairs : [...pairs, [v, a[i + 1]]]), []));
    const expectedText = (await page.locator(`#${attrs['aria-describedby'].split(' ')[0]}`).textContent()).trim().replace(/\s+/g, ' ');
    const actual = (nodes[0].description?.value || '').replace(/\s+/g, ' ');
    if (!actual.includes(expectedText)) bad.push(`${attrs.id || attrs['data-role'] || attrs['aria-describedby']}: "${actual.slice(0, 60)}"`);
  }
  assert.deepEqual(bad, [], 'accessible description missing');
  return nodeIds.length;
}

async function mobileLayout(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'horizontal page scroll at 375px');
  const small = await page.evaluate(() => Array.from(document.querySelectorAll(
    '#main :is(button, input:not([type=checkbox]):not([type=radio]), select, textarea, summary)',
  )).filter((el) => el.checkVisibility() && !el.closest('dialog:not([open])')).map((el) => {
    const r = el.getBoundingClientRect();
    return { r, html: el.outerHTML.slice(0, 80) };
  }).filter(({ r }) => r.width < 44 || r.height < 44).map(({ r, html }) => `${Math.round(r.width)}x${Math.round(r.height)} ${html}`));
  assert.deepEqual(small, [], 'touch targets under 44px');
}

async function popoverContrast(page, touch) {
  // Sample the rendered text against the opaque popover surface. Axe can report
  // top-layer popovers as overlapped by the page behind them.
  const helps = page.locator('#lab-mount [data-explain]');
  const total = await helps.count();
  for (const index of [0, Math.floor(total / 2), total - 1]) {
    const help = helps.nth(index);
    await help.evaluate((button) => button.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
    if (touch) await help.tap(); else await help.focus();
    const popover = page.locator(`#${await help.getAttribute('aria-controls')}`);
    await popover.waitFor({ state: 'visible' });
    const box = await popover.boundingBox();
    const { width, height } = page.viewportSize();
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `popover off screen ${JSON.stringify(box)}`);
    const samples = await popover.evaluate((popup) => {
      function luminance(color) {
        const channels = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color);
        if (!channels) throw new Error(`Expected opaque RGB, got ${color}`);
        const [red, green, blue] = channels.slice(1).map((channel) => {
          const value = Number(channel) / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      }

      const background = luminance(getComputedStyle(popup).backgroundColor);
      return Array.from(popup.querySelectorAll('.lab-explain-part, strong'), (item) => {
        const foreground = luminance(getComputedStyle(item).color);
        const contrast = (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
        const rect = item.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return { contrast, visible: popup.contains(hit) };
      });
    });
    assert.equal(samples.length, 4);
    assert.ok(samples.every(({ contrast, visible }) => visible && contrast >= 4.5),
      `popover text obscured or below 4.5:1 contrast: ${JSON.stringify(samples)}`);
    if (touch) await page.touchscreen.tap(2, 2); else await page.keyboard.press('Escape');
    await popover.waitFor({ state: 'hidden' });
  }
}

async function run(browser, mobile, english, dark) {
  const context = await browser.newContext({
    viewport: { width: mobile ? 375 : 1280, height: mobile ? 667 : 900 }, hasTouch: mobile, isMobile: mobile,
    locale: english ? 'en' : 'pt-BR', colorScheme: dark ? 'dark' : 'light',
  });
  await context.addInitScript((ids) => { for (const lab of ids) localStorage.setItem(`blocolab.tour.lab-${lab}`, 'seen'); }, labs);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('Accessibility.enable');
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const label = `${mobile ? 375 : 1280}px ${english ? 'EN' : 'PT-BR'} ${dark ? 'dark' : 'light'}`;
  for (const lab of labs) {
    await page.goto(`${base}/#lab-${lab}`);
    await page.locator('#lab-mount [data-explain]').first().waitFor();
    await page.mouse.move(0, 0);
    const described = await descriptions(page, cdp);
    let tabbed = '';
    if (!mobile) tabbed = `, ${await keyboardReach(page)} reached by Tab with visible focus`;
    else await mobileLayout(page);
    await popoverContrast(page, mobile);
    console.log(`${label} ${lab}: ${described} described controls${tabbed}${mobile ? ', no overflow, targets >=44px' : ''}, popover contrast ok`);
  }
  assert.deepEqual(errors, []);
  await context.close();
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await run(browser, false, false, false);
    await run(browser, false, true, true);
    await run(browser, true, true, true);
    await run(browser, true, false, false);
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
