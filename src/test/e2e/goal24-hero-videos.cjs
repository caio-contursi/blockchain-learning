// Goal 24: the five background videos of the Home hero (UX-01 contrast, UX-05, UX-06, UX-12).
// Usage: node goal24-hero-videos.cjs [baseUrl]   (default http://localhost:8080)
// STATIC_ROOT=<repo root> serves that tree's front end over the running backend (see serve-worktree.cjs).
// ONLY=play,contrast runs one part. Screenshots go to src/test/e2e/target/e2e/goal24-*.png.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright-core');
const { serveWorktree } = require('./serve-worktree.cjs');

const base = process.argv[2] || 'http://localhost:8080';
const shots = path.join(__dirname, 'target', 'e2e');
fs.mkdirSync(shots, { recursive: true });
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const wants = (part) => !only || only.has(part);
const NAMES = ['hero-1-blocks', 'hero-2-mining', 'hero-3-network', 'hero-4-key', 'hero-5-contract'];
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

async function openPage(browser, { width = 1280, height = 900, reducedMotion = 'no-preference', hash = '#inicio', theme = 'light', setup = null } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion });
  const page = await context.newPage();
  page.errors = [];
  page.videos = [];
  page.on('pageerror', (error) => page.errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') page.errors.push(message.text()); });
  page.on('request', (request) => { if (request.url().endsWith('.mp4')) page.videos.push(path.basename(request.url(), '.mp4')); });
  if (process.env.STATIC_ROOT) await serveWorktree(page, process.env.STATIC_ROOT);
  if (setup) await setup(page);
  await page.goto(`${base}/${hash}`);
  await page.waitForFunction(() => document.querySelector('#main')?.getAttribute('aria-busy') !== 'true' && document.querySelector('#main h1'));
  if (theme === 'dark') await page.locator('#theme-toggle').evaluate((toggle) => toggle.click()); // on a phone it sits in the closed menu
  await page.mouse.move(2, height - 2);
  return page;
}

/** The video on screen (or 'still'), and whether it moves. */
const hero = (page) => page.evaluate(() => {
  const video = document.querySelector('.home-hero .hero-bg video.is-front');
  return video ? { name: video.src.split('/').pop().replace('.mp4', ''), paused: video.paused, ended: video.ended, time: video.currentTime } : { name: 'still' };
});
const waitFor = (page, name, timeout = 9000) => page.waitForFunction((wanted) =>
  document.querySelector('.hero-bg video.is-front')?.src.endsWith(`${wanted}.mp4`), name, { timeout, polling: 50 });
const allPaused = (page) => page.evaluate(() => [...document.querySelectorAll('.hero-bg video')].every((video) => video.paused));
const setHidden = (page, hidden) => page.evaluate((value) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

const playJourneys = (browser) => [
  journey('UX-12', 'the five videos play in order and start again at the first, loading one ahead', async () => {
    const page = await openPage(browser);
    await waitFor(page, NAMES[0]);
    assert.ok(new Set(page.videos).size <= 2, `one file ahead at most (${page.videos})`);
    for (const [index, name] of [...NAMES.slice(1), NAMES[0]].entries()) {
      await waitFor(page, name);
      const seen = new Set(page.videos).size;
      assert.ok(seen <= Math.min(5, index + 3), `${name}: one file ahead at most (${seen})`);
    }
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }),

  journey('UX-05', 'hover: the current video finishes and the next one waits until the mouse leaves', async () => {
    const page = await openPage(browser);
    await waitFor(page, NAMES[0]);
    await page.locator('#home-title').hover();
    await page.waitForFunction(() => document.querySelector('.hero-bg video.is-front').ended, null, { timeout: 7000 });
    await page.waitForTimeout(1500);
    assert.equal((await hero(page)).name, NAMES[0], 'the last frame stays');
    await page.mouse.move(2, 898);
    await waitFor(page, NAMES[1], 2000);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }),

  journey('UX-05', 'keyboard focus on a hero link holds the next video, and leaving it lets it start', async () => {
    const page = await openPage(browser);
    await waitFor(page, NAMES[0]);
    await page.locator('.home-hero-action').focus();
    await page.waitForFunction(() => document.querySelector('.hero-bg video.is-front').ended, null, { timeout: 7000 });
    await page.waitForTimeout(1500);
    assert.equal((await hero(page)).name, NAMES[0]);
    await page.keyboard.press('Tab'); // the quiz link: still in the hero
    await page.waitForTimeout(500);
    assert.equal((await hero(page)).name, NAMES[0], 'the second link holds too');
    await page.evaluate(() => document.activeElement.blur());
    await waitFor(page, NAMES[1], 2000);
    await page.context().close();
  }),

  ...[375, 1211, 1280].map((width) => journey('UX-05', `${width}px: the Laboratory page pauses the videos, and Home plays them again although the h1 has focus`, async () => {
    const page = await openPage(browser, { width });
    await waitFor(page, NAMES[0]);
    // The hero link, clicked with the mouse: the pointer and the focus are both in the hero when it goes away.
    await page.locator('.home-hero-action').click();
    await page.waitForFunction(() => document.querySelector('.janela')?.dataset.vista === 'explorar');
    // Waits for the pause itself: on a busy computer it can come later than a fixed wait allows.
    await page.waitForFunction(() => [...document.querySelectorAll('.hero-bg video')].every((video) => video.paused), null, { timeout: 3000 });
    const requested = page.videos.length;
    await page.waitForTimeout(4500);
    assert.equal(await allPaused(page), true, 'nothing plays unseen');
    assert.equal(page.videos.length, requested, 'nothing downloads unseen');
    await page.evaluate(() => { location.hash = '#inicio'; });
    await page.waitForFunction(() => document.activeElement?.id === 'home-title');
    await page.mouse.move(2, 898);
    await waitFor(page, NAMES[0]);
    await waitFor(page, NAMES[1]); // the h1 still has focus
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'home-title');
    assert.deepEqual(page.errors, []);
    await page.context().close();
  })),

  // The hero link switches at once; the menu slides the page, which can leave a sliver of the hero at the edge.
  ...[1280, 1211, 375].flatMap((width) => [0, 1500].map((delay) => journey('UX-05', `${width}px: a menu slide to the Laboratory ${delay ? 'after' : 'during'} the first fade pauses the videos and downloads nothing more`, async () => {
    const page = await openPage(browser, { width });
    if (delay) {
      await waitFor(page, NAMES[0]);
      await page.waitForTimeout(delay);
      if (await page.locator('#menu-toggle').isVisible()) await page.locator('#menu-toggle').click();
      await page.locator('#navigation a[href="#laboratorio"]').click();
    } else {
      // Clicked inside the page as soon as the video shows: the slide (500 ms) has to end before the fade (1200 ms).
      await page.evaluate(() => new Promise((resolve) => {
        const click = () => {
          if (!document.querySelector('.hero-bg video.is-front')) return requestAnimationFrame(click);
          const toggle = document.querySelector('#menu-toggle');
          if (toggle.offsetParent) toggle.click();
          document.querySelector('#navigation a[href="#laboratorio"]').click();
          return resolve();
        };
        click();
      }));
    }
    await page.waitForFunction(() => document.querySelector('.janela')?.dataset.vista === 'explorar');
    await page.waitForFunction(() => [...document.querySelectorAll('.hero-bg video')].every((video) => video.paused), null, { timeout: 3000 });
    const before = page.videos.length;
    const stopped = await hero(page);
    await page.waitForTimeout(4500);
    assert.deepEqual(await hero(page), stopped, 'the video stands still');
    assert.equal(page.videos.length, before, 'nothing downloads unseen');
    await page.evaluate(() => { location.hash = '#inicio'; });
    await page.mouse.move(2, 898);
    await waitFor(page, NAMES[1]);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }))),

  journey('UX-05', 'a direct link to the Laboratory downloads no video', async () => {
    const page = await openPage(browser, { hash: '#laboratorio', width: 1211 });
    await page.waitForTimeout(2000);
    assert.deepEqual(page.videos, []);
    await page.context().close();
  }),

  journey('UX-05', 'scrolling the hero away or hiding the tab pauses at once; the same video goes on after', async () => {
    const page = await openPage(browser, { height: 700 });
    await waitFor(page, NAMES[0]);
    const check = async (leave, back, label) => {
      const before = (await hero(page)).name;
      await leave();
      await page.waitForFunction(() => [...document.querySelectorAll('.hero-bg video')].every((video) => video.paused), null, { timeout: 1000 });
      const stopped = await hero(page);
      await page.waitForTimeout(1200);
      assert.equal((await hero(page)).time, stopped.time, `${label}: stands still`);
      await back();
      await page.waitForFunction((time) => document.querySelector('.hero-bg video.is-front').currentTime > time, stopped.time, { timeout: 3000 });
      assert.equal((await hero(page)).name, before, `${label}: the same video goes on`);
    };
    await check(() => page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' })),
      () => page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })), 'scrolled away');
    await check(() => setHidden(page, true), () => setHidden(page, false), 'hidden tab');
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }),

  ...[['reduced motion', { reducedMotion: 'reduce' }], ['data saver', { setup: (page) => page.addInitScript(() => {
    Object.defineProperty(Object.getPrototypeOf(navigator.connection), 'saveData', { get: () => true });
  }) }]].map(([label, options]) => journey('UX-05', `${label}: only the still of the first video, and no video download`, async () => {
    const page = await openPage(browser, options);
    await page.waitForTimeout(3000);
    assert.deepEqual(page.videos, []);
    assert.equal(await page.locator('.hero-bg video').count(), 0);
    const still = await page.locator('.hero-bg img').evaluate((img) => ({ src: img.src, loaded: img.naturalWidth, opacity: getComputedStyle(img).opacity }));
    assert.ok(still.src.endsWith('hero-1-blocks.webp') && still.loaded === 1280 && still.opacity === '1', JSON.stringify(still));
    if (label === 'reduced motion') {
      for (const width of [375, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.screenshot({ path: path.join(shots, `goal24-hero-reduced-motion-${width}.png`) });
      }
    }
    assert.deepEqual(page.errors, []);
    await page.context().close();
  })),

  journey('UX-12', 'a broken file is skipped', async () => {
    const page = await openPage(browser, { setup: (p) => p.route('**/hero-2-mining.mp4', (route) => route.fulfill({ status: 200, contentType: 'video/mp4', body: 'broken' })) });
    await waitFor(page, NAMES[0]);
    await waitFor(page, NAMES[2]);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }),

  journey('UX-12', 'when every file is broken, or play() is refused, the still stays with no errors', async () => {
    const broken = (p) => p.route('**/*.mp4', (route) => route.fulfill({ status: 200, contentType: 'video/mp4', body: 'broken' }));
    const refused = (p) => p.addInitScript(() => { HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('refused', 'NotAllowedError')); });
    for (const setup of [broken, refused]) {
      const page = await openPage(browser, { setup });
      await page.waitForTimeout(2500);
      assert.equal((await hero(page)).name, 'still');
      assert.equal(await page.locator('.hero-bg video.is-active').count(), 0);
      assert.equal(await page.locator('.hero-bg img').evaluate((img) => getComputedStyle(img).opacity), '1');
      assert.deepEqual(page.errors, []);
      await page.context().close();
    }
  }),

  journey('UX-06', 'the layer is decorative: hidden from screen readers, silent, no controls, never in the Tab order', async () => {
    const page = await openPage(browser);
    await waitFor(page, NAMES[0]);
    const layer = await page.locator('.hero-bg').evaluate((el) => ({
      hidden: el.getAttribute('aria-hidden'),
      alts: [...el.querySelectorAll('img')].map((img) => img.getAttribute('alt')),
      videos: [...el.querySelectorAll('video')].map((v) => [v.muted, v.playsInline, v.controls, v.disablePictureInPicture]),
      focusable: el.querySelectorAll('a, button, [tabindex]').length,
    }));
    assert.deepEqual(layer, { hidden: 'true', alts: [''], videos: [[true, true, false, true], [true, true, false, true]], focusable: 0 });
    await page.locator('.skip-link').focus();
    for (let i = 0; i < 25; i += 1) {
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => Boolean(document.activeElement?.closest('.hero-bg'))), false);
    }
    await page.context().close();
  }),

  journey('UX-12', 'a menu slide away from Home shows the frame on screen and requests no video again', async () => {
    const page = await openPage(browser);
    await waitFor(page, NAMES[0]);
    await page.waitForTimeout(1500);
    const requested = page.videos.length;
    await page.evaluate(() => {
      new MutationObserver(() => {
        const ghost = document.querySelector('.page-slide-ghost');
        if (ghost) window.__ghost ??= { canvases: ghost.querySelectorAll('.hero-bg canvas.is-front').length, videos: ghost.querySelectorAll('video').length };
      }).observe(document.querySelector('#main'), { childList: true });
    });
    await page.locator('#navigation a[href="#carreira"]').click();
    await page.waitForFunction(() => window.__ghost, null, { timeout: 3000 });
    assert.deepEqual(await page.evaluate(() => window.__ghost), { canvases: 1, videos: 0 });
    await page.waitForTimeout(700);
    assert.equal(page.videos.length, requested);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }),
];

/** Lowest contrast of the white hero text against the pixels really behind it, over every video, moment and theme. */
const contrastJourneys = (browser) => [320, 375, 768, 1023, 1211, 1440].map((width) =>
  journey('UX-01', `${width}px: hero text keeps 4.5:1 on every video in both themes`, async () => {
    let lowest = { ratio: Infinity };
    for (const theme of ['light', 'dark']) {
      const page = await openPage(browser, { width, theme });
      await waitFor(page, NAMES[0]);
      await setHidden(page, true); // stops the player, so the frames below stay put
      await page.waitForTimeout(1300);
      const show = (name, time) => page.evaluate(async ([file, at]) => {
        const video = document.querySelector('.hero-bg video.is-front');
        if (!video.src.endsWith(`${file}.mp4`)) {
          video.src = `videos/home/${file}.mp4`;
          await new Promise((resolve) => { video.addEventListener('loadeddata', resolve, { once: true }); });
        }
        video.currentTime = at;
        await new Promise((resolve) => { video.addEventListener('seeked', resolve, { once: true }); });
        await new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
      }, [name, time]);
      const texts = await page.evaluate(() => {
        const box = document.querySelector('.home-hero').getBoundingClientRect();
        return ['#home-title', '.home-hero-lead', '.home-hero-quiz'].flatMap((selector) => {
          const el = document.querySelector(selector);
          const range = document.createRange();
          range.selectNodeContents(el);
          return [...range.getClientRects()].map((r) => ({ selector, color: getComputedStyle(el).color, x: r.x - box.x, y: r.y - box.y, w: r.width, h: r.height }));
        });
      });
      for (const [index, name] of NAMES.entries()) {
        if (theme === 'light' && [375, 768, 1211, 1440].includes(width)) {
          await show(name, 3.4);
          await page.screenshot({ path: path.join(shots, `goal24-hero-${index + 1}-${width}.png`) });
        }
        await page.addStyleTag({ content: '.home-hero-content, .home-hero-content * { color: transparent !important; }' }).then((tag) => tag.evaluate((el) => { el.id = 'no-text'; }));
        for (const time of [0.1, 1.3, 2.6, 3.9]) {
          await show(name, time);
          const shot = (await page.locator('.home-hero').screenshot({ animations: 'allow' })).toString('base64');
          const found = await page.evaluate(async ([data, rects]) => {
            const image = new Image();
            image.src = `data:image/png;base64,${data}`;
            await image.decode();
            const canvas = new OffscreenCanvas(image.width, image.height);
            const context = canvas.getContext('2d');
            context.drawImage(image, 0, 0);
            const linear = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
            const luminance = (r, g, b) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
            let low = { ratio: Infinity };
            for (const { selector, color, x, y, w, h } of rects) {
              const text = luminance(...color.match(/[\d.]+/g).slice(0, 3).map(Number));
              const pixels = context.getImageData(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h)).data;
              for (let i = 0; i < pixels.length; i += 4) {
                if (pixels[i + 3] === 0) continue;
                const back = luminance(pixels[i], pixels[i + 1], pixels[i + 2]);
                const ratio = (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05);
                if (ratio < low.ratio) low = { ratio, selector };
              }
            }
            return low;
          }, [shot, texts]);
          if (found.ratio < lowest.ratio) lowest = { ...found, theme, name, time };
        }
        await page.evaluate(() => document.querySelector('#no-text').remove());
      }
      await page.context().close();
    }
    console.log(`  ${width}px lowest contrast ${lowest.ratio.toFixed(2)}:1 (${lowest.selector}, ${lowest.name} at ${lowest.time}s, ${lowest.theme})`);
    assert.ok(lowest.ratio >= 4.5, `lowest ${JSON.stringify(lowest)}`);
  }));

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  if (wants('play')) await Promise.all(playJourneys(browser));
  if (wants('contrast')) await Promise.all(contrastJourneys(browser));
  await browser.close();
  fs.writeFileSync(path.join(shots, 'goal24-results.json'), JSON.stringify(results, null, 2));
  const failed = results.filter(({ status }) => status === 'failed').length;
  console.log(`${results.length - failed}/${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
})();
