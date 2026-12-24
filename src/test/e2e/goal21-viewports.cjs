// Goal 21 LAY (UX-01, UX-07): one aligned container from 320 to 1440 px and at 200% zoom.
// Usage: node goal21-viewports.cjs [baseUrl]   (default http://localhost:8080)
// The worktree's static files (js, css, images, i18n and index.html with layout.css linked) are served over
// the running backend with page.route, so the check works before the Orchestrator integrates the link.
// /api calls pass through to the running app.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { resolve } = path;

const tools = fs.existsSync(path.join(__dirname, 'node_modules'))
  ? path.join(__dirname, 'node_modules')
  : process.env.E2E_TOOLS || path.resolve(__dirname, '../../../../1PRJ2.0/src/test/e2e/node_modules');
const { chromium } = require(path.join(tools, 'playwright-core'));
const base = process.argv[2] || 'http://localhost:8080';
const staticRoot = resolve(__dirname, '../../main/resources/static');
const outDir = resolve(__dirname, 'target/e2e');
fs.mkdirSync(outDir, { recursive: true });

const PAGES = ['inicio', 'laboratorio', 'entrar', 'lab-hash', 'aula-1'];
const SCREENSHOT_WIDTHS = new Set([320, 375, 768, 1024, 1280, 1440]);
// The six widths plus one pixel either side of each breakpoint (40, 48, 64 and 80rem).
const WIDTHS = process.env.QUICK ? [320, 375, 768, 1280, 1440] : [320, 375, 639, 640, 641, 767, 768, 769, 1023, 1024, 1025, 1279, 1280, 1281, 1440];
const VIEWPORTS = [
  ...WIDTHS.map((width) => ({ name: String(width), width, height: 900, scale: 1 })),
  // 200% zoom of a 1280 px window: a 640 px viewport at device scale factor 2.
  { name: 'zoom200', width: 640, height: 450, scale: 2 },
];
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.json': 'application/json', '.html': 'text/html', '.mp4': 'video/mp4' };

async function serveWorktree(context) {
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(base).origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/actuator')) return route.continue();
    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    const file = resolve(staticRoot, rel);
    if (!file.startsWith(staticRoot) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.continue();
    let body = fs.readFileSync(file);
    if (rel === 'index.html' && !body.includes('layout.css')) {
      body = Buffer.from(body.toString('utf8').replace(/(<link rel="stylesheet" href="\.\/styles\.css[^>]*>)/, '$1\n  <link rel="stylesheet" href="./layout.css">'));
    }
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body });
  });
}

async function measure(page) {
  return page.evaluate(() => {
    const left = (element) => (element ? Math.round(element.getBoundingClientRect().left * 10) / 10 : null);
    const inner = document.querySelector('.topbar-inner');
    const main = document.querySelector('#main');
    const footer = document.querySelector('.footer :is(.footer-about, .footer-group)'); // Goal 22: the first footer column
    // Panels of the Home/Laboratory track: only the one without inert is on screen.
    const scope = document.querySelector('#main .painel:not([inert])') || document.querySelector('#main');
    const h1 = scope.querySelector('h1');
    // Content box: the panel's .container when there is one, else #main.
    const box = scope.querySelector('.container') || main;
    return {
      scrollWidth: document.scrollingElement.scrollWidth,
      innerWidth: window.innerWidth,
      headerHeight: Math.round(inner.getBoundingClientRect().height),
      brandLeft: left(document.querySelector('.topbar-inner .brand')),
      mainContentLeft: Math.round((box.getBoundingClientRect().left + parseFloat(getComputedStyle(box).paddingLeft)) * 10) / 10,
      h1Left: left(h1),
      footerLeft: left(footer),
      home: Boolean(scope.querySelector('.home-hero, .home-content')),
      menuButton: getComputedStyle(document.querySelector('#menu-toggle')).display,
    };
  });
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const failures = [];
  const check = (label, condition, detail) => { if (!condition) failures.push(`${label}: ${detail}`); };
  try {
    for (const locale of ['pt-BR', 'en']) {
      for (const viewport of VIEWPORTS) {
        const context = await browser.newContext({
          viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: viewport.scale, locale,
        });
        await context.addInitScript((lang) => {
          for (const lab of ['hash', 'block', 'chain', 'distributed', 'tokens', 'coinbase']) localStorage.setItem('blocolab.tour.lab-' + lab, 'seen');
          localStorage.setItem('blocolab.language', lang);
        }, locale);
        await serveWorktree(context);
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        for (const name of PAGES) {
          const label = `${name} ${viewport.name}px ${locale}`;
          await page.goto(`${base}/#${name}`);
          await page.locator('#main').waitFor();
          await page.waitForLoadState('networkidle');
          await page.waitForTimeout(1000); // the 780 ms track slide must have ended
          const m = await measure(page);
          check(label, m.scrollWidth <= m.innerWidth, `sideways scroll: scrollWidth ${m.scrollWidth} > innerWidth ${m.innerWidth}`);
          // Covers: UX-13 (Goal 23): from 768 to 1023 px the menu has its own row and the controls wrap below it.
          const wrapped = viewport.scale === 1 && viewport.width >= 768 && viewport.width < 1024;
          check(label, wrapped ? m.headerHeight > 72 && m.headerHeight <= 120 : m.headerHeight === 72, `header height ${m.headerHeight}px, expected ${wrapped ? '73-120' : 72}`);
          // The header container and the page content share one left edge (the home hero and the footer too).
          if (m.home) check(label, m.h1Left === null || Math.abs(m.h1Left - m.brandLeft) <= 1, `h1 left ${m.h1Left} vs brand ${m.brandLeft}`);
          else check(label, Math.abs(m.mainContentLeft - m.brandLeft) <= 1, `main content left ${m.mainContentLeft} vs brand ${m.brandLeft}`);
          check(label, m.footerLeft === null || Math.abs(m.footerLeft - m.brandLeft) <= 1, `footer left ${m.footerLeft} vs brand ${m.brandLeft}`);
          // Goal 23 (UX-13): the full menu starts at 48rem (768 px); below it the menu button shows.
          const wide = viewport.width >= 768 && viewport.scale === 1;
          check(label, wide ? m.menuButton === 'none' : m.menuButton !== 'none', `menu button display ${m.menuButton} at ${viewport.width}px`);
          if (SCREENSHOT_WIDTHS.has(viewport.width) && viewport.scale === 1 && locale === 'pt-BR' || (viewport.name === 'zoom200' && locale === 'pt-BR')) {
            await page.screenshot({ fullPage: true, path: resolve(outDir, `goal21-${name}-${viewport.name}.png`) });
          }
        }
        check(`${viewport.name}px ${locale}`, errors.length === 0, `page errors: ${errors.join(' | ')}`);
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  if (failures.length) {
    console.error(`${failures.length} layout check(s) failed:\n- ${failures.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`goal21-viewports: ${PAGES.length} pages x ${VIEWPORTS.length} viewports x 2 languages passed. Screenshots in ${outDir}`);
})().catch((error) => { console.error(error); process.exit(1); });
