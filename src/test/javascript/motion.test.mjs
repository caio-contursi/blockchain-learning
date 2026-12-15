import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  MENU_ORDER, TIMINGS, createIndicatorController, menuSlideDirection, createTrackSlider, hideSkeleton, routeIdOf, showSkeleton, skeletonShape,
} from '../../main/resources/static/motion.js';

function indicator(overrides = {}) {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const log = [];
  const controller = createIndicatorController({
    overlayRoutes: ['laboratorio', 'avaliacoes'],
    timings: { ...TIMINGS, ...overrides },
    view: { show: () => log.push('show'), hide: () => log.push('hide'), slow: () => log.push('slow') },
  });
  const send = (id, phase, to = 'laboratorio', type = 'route') => controller.handle({ id, type, to, phase });
  return { controller, log, send };
}

test('UX-04 the TIMINGS match the brief', () => {
  assert.equal(TIMINGS.carouselIntervalMs, 5000);
  assert.equal(TIMINGS.carouselCrossfadeMs, 1200);
  assert.deepEqual([TIMINGS.overlayEnterMs, TIMINGS.overlaySpinMsPerTurn, TIMINGS.overlayExitMs], [220, 850, 340]);
  assert.equal(TIMINGS.routeMinimumMs, 0);
  assert.equal(TIMINGS.safetyTimeoutMs, 10000);
  assert.equal(TIMINGS.anchorScrollMs, 700);
  assert.equal(TIMINGS.themeThumbMs, 300);
});

test('UX-03 Goal 22 G2: the menu slide lasts 500 ms with cubic-bezier(.22, 1, .36, 1)', () => {
  assert.equal(TIMINGS.menuSlideMs, 500);
  assert.equal(TIMINGS.menuSlideEasing, 'cubic-bezier(.22, 1, .36, 1)');
});

test('UX-16 menu slide direction follows the menu order Home, Laboratory, Assessments, Career', () => {
  assert.deepEqual(MENU_ORDER, ['inicio', 'laboratorio', 'avaliacoes', 'carreira']);
  assert.equal(menuSlideDirection('avaliacoes', 'carreira'), 'right', 'Assessments -> Career');
  assert.equal(menuSlideDirection('inicio', 'carreira'), 'right', 'Home -> Career');
  assert.equal(menuSlideDirection('carreira', 'laboratorio'), 'left', 'Career -> Laboratory');
  assert.equal(menuSlideDirection('inicio', 'laboratorio'), 'right', 'Home -> Laboratory');
  assert.equal(menuSlideDirection('laboratorio', 'avaliacoes'), 'right', 'Laboratory -> Assessments');
  assert.equal(menuSlideDirection('inicio', 'avaliacoes'), 'right', 'Home -> Assessments');
  assert.equal(menuSlideDirection('avaliacoes', 'inicio'), 'left', 'Assessments -> Home');
  assert.equal(menuSlideDirection('laboratorio', 'inicio'), 'left', 'Laboratory -> Home');
  assert.equal(menuSlideDirection('avaliacoes', 'laboratorio'), 'left', 'Assessments -> Laboratory');
});

test('UX-03 no slide for the same menu page or a page outside the menu', () => {
  for (const section of MENU_ORDER) assert.equal(menuSlideDirection(section, section), null, section);
  assert.equal(menuSlideDirection('entrar', 'inicio'), null);
  assert.equal(menuSlideDirection('inicio', 'configuracoes'), null);
  assert.equal(menuSlideDirection(undefined, 'laboratorio'), null);
});

test('UX-05 under reduced motion every menu change is instant', () => {
  for (const from of MENU_ORDER) {
    for (const to of MENU_ORDER) assert.equal(menuSlideDirection(from, to, { reducedMotion: true }), null, `${from} -> ${to}`);
  }
});

test('UX-05 Goal 22 removed the page fade, the track slide and the menu underline timings', () => {
  for (const key of ['trackMs', 'trackEasing', 'exploreBackgroundMs', 'pageExitMs', 'pageEnterMs', 'pageOffsetPx', 'pageScale', 'underlineMs']) {
    assert.equal(key in TIMINGS, false, key);
  }
});

test('UX-10 late completion of an older navigation keeps the newest indicator', () => {
  const { controller, log, send } = indicator();
  send(41, 'start');
  send(42, 'start');
  mock.timers.tick(TIMINGS.overlayShowDelayMs);
  assert.equal(controller.visible, true);
  send(41, 'error');
  assert.equal(controller.visible, true, 'the error of 41 must not hide the indicator of 42');
  send(42, 'complete');
  assert.equal(controller.visible, false);
  assert.deepEqual(log, ['show', 'hide']);
  controller.reset();
  mock.timers.reset();
});

test('UX-10 a stale start of an older navigation is ignored', () => {
  const { controller, log, send } = indicator();
  send(42, 'start');
  send(41, 'start', 'avaliacoes');
  mock.timers.tick(TIMINGS.overlayShowDelayMs);
  send(42, 'complete');
  assert.deepEqual(log, ['show', 'hide']);
  controller.reset();
  mock.timers.reset();
});

test('UX-04 a quick route never flashes the indicator', () => {
  const { controller, log, send } = indicator();
  send(1, 'start');
  mock.timers.tick(TIMINGS.overlayShowDelayMs - 1);
  send(1, 'complete');
  mock.timers.tick(TIMINGS.safetyTimeoutMs);
  assert.deepEqual(log, []);
  controller.reset();
  mock.timers.reset();
});

test('UX-04 only route navigations to overlay routes show the indicator', () => {
  const { controller, log, send } = indicator();
  send(1, 'start', 'inicio', 'anchor');
  send(2, 'start', 'inicio', 'panel');
  send(3, 'start', 'comecar', 'route');
  mock.timers.tick(TIMINGS.safetyTimeoutMs);
  assert.deepEqual(log, []);
  controller.reset();
  mock.timers.reset();
});

test('UX-04 a navigation that is not an overlay route hides the previous indicator', () => {
  const { controller, log, send } = indicator();
  send(1, 'start');
  mock.timers.tick(TIMINGS.overlayShowDelayMs);
  send(2, 'start', 'inicio', 'panel');
  assert.deepEqual(log, ['show', 'hide']);
  controller.reset();
  mock.timers.reset();
});

test('UX-04 the safety timeout unblocks the page and says it is taking longer', () => {
  const { controller, log, send } = indicator();
  send(1, 'start');
  mock.timers.tick(TIMINGS.safetyTimeoutMs);
  assert.deepEqual(log, ['show', 'slow']);
  send(1, 'complete');
  assert.deepEqual(log, ['show', 'slow', 'hide']);
  controller.reset();
  mock.timers.reset();
});

test('UX-04 a minimum time keeps the indicator up, and a newer start clears the old timers', () => {
  const { controller, log, send } = indicator({ routeMinimumMs: 1000 });
  send(1, 'start');
  mock.timers.tick(0);
  assert.deepEqual(log, ['show']);
  mock.timers.tick(300);
  send(1, 'complete');
  assert.deepEqual(log, ['show'], 'still inside the minimum');
  mock.timers.tick(700);
  assert.deepEqual(log, ['show', 'hide']);
  controller.reset();
  mock.timers.reset();
});

test('UX-04 reset on Back or Forward hides at once and the next start works', () => {
  const { controller, log, send } = indicator();
  send(5, 'start');
  mock.timers.tick(TIMINGS.overlayShowDelayMs);
  controller.reset();
  assert.deepEqual(log, ['show', 'hide']);
  mock.timers.tick(TIMINGS.safetyTimeoutMs);
  assert.deepEqual(log, ['show', 'hide'], 'no timer survives the reset');
  send(6, 'start');
  mock.timers.tick(TIMINGS.overlayShowDelayMs);
  assert.deepEqual(log, ['show', 'hide', 'show']);
  controller.reset();
  mock.timers.reset();
});

test('UX-06 the page skeleton has three lines of 24, 56 and 24 px and three 288 px cards', () => {
  const { lines, cards } = skeletonShape('page');
  assert.deepEqual(lines.map((line) => [line.height, line.width]), [[24, '160px'], [56, '75%'], [24, '50%']]);
  assert.deepEqual(cards.map((card) => card.height), [288, 288, 288]);
});

test('UX-06 the dashboard skeleton exists and unknown shapes fall back to the page shape', () => {
  assert.ok(skeletonShape('dashboard').cards.length > 3);
  assert.deepEqual(skeletonShape('nope'), skeletonShape('page'));
});

function fakeRegion() {
  const attrs = {};
  const children = [];
  const doc = {
    createElement: () => {
      const element = { className: '', style: {}, children: [], attrs: {}, setAttribute(n, v) { this.attrs[n] = v; }, append(...c) { this.children.push(...c); }, remove() { children.splice(children.indexOf(this), 1); } };
      return element;
    },
  };
  return {
    ownerDocument: doc,
    attrs,
    children,
    setAttribute: (n, v) => { attrs[n] = v; },
    removeAttribute: (n) => { delete attrs[n]; },
    append: (child) => children.push(child),
    querySelector: () => children[0] ?? null,
  };
}

test('UX-06 showSkeleton marks the region busy once and hideSkeleton clears aria-busy', () => {
  const region = fakeRegion();
  showSkeleton(region, 'dashboard');
  showSkeleton(region, 'dashboard');
  assert.equal(region.attrs['aria-busy'], 'true');
  assert.equal(region.children.length, 1);
  assert.equal(region.children[0].attrs['aria-hidden'], 'true');
  hideSkeleton(region);
  assert.equal('aria-busy' in region.attrs, false);
  assert.equal(region.children.length, 0);
});

function fakeJanela(vista = 'inicio') {
  const listeners = {};
  const track = {
    addEventListener: (type, handler) => { listeners[type] = handler; },
    removeEventListener: (type) => { delete listeners[type]; },
  };
  const janela = {
    dataset: { vista },
    style: { minHeight: '' },
    querySelector: () => track,
    querySelectorAll: () => [{ offsetHeight: 400 }, { offsetHeight: 900 }],
  };
  return { janela, track, listeners };
}

test('UX-03 the track switches panels at once and releases any reserved height', async () => {
  const { janela } = fakeJanela();
  janela.style.minHeight = '900px';
  const slide = createTrackSlider();
  await slide(janela, 'explorar');
  assert.equal(janela.dataset.vista, 'explorar');
  assert.equal(janela.style.minHeight, '');
  await slide(janela, 'inicio');
  assert.equal(janela.dataset.vista, 'inicio');
});

test('UX-05 the track switch is instant for everyone: no timer, no transitionend wait', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const { janela, listeners } = fakeJanela();
  let settled = false;
  createTrackSlider()(janela, 'explorar').then(() => { settled = true; });
  await Promise.resolve();
  assert.equal(settled, true, 'resolved without ticking any timer');
  assert.deepEqual(Object.keys(listeners), [], 'no transition listener');
  mock.timers.reset();
});

test('UX-04 a route navigation to "#avaliacoes" (as NAV sends it) shows the indicator for the overlay route "avaliacoes"', () => {
  assert.deepEqual(['#avaliacoes', 'avaliacoes', '#avaliacoes?x=1', '', undefined].map(routeIdOf), ['avaliacoes', 'avaliacoes', 'avaliacoes', '', '']);
  const { controller, log, send } = indicator();
  send(1, 'start', '#avaliacoes');
  mock.timers.tick(TIMINGS.overlayShowDelayMs);
  assert.deepEqual(log, ['show']);
  send(1, 'complete', '#avaliacoes');
  assert.deepEqual(log, ['show', 'hide']);
  controller.reset();
  mock.timers.reset();
});
