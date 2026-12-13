import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  TIMINGS, createIndicatorController, createTrackSlider, hideSkeleton, routeIdOf, showSkeleton, skeletonShape, transitionPage,
} from '../../main/resources/static/motion.js';
import { createCarouselController } from '../../main/resources/static/hero-carousel.js';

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
  assert.equal(TIMINGS.trackMs, 780);
  assert.equal(TIMINGS.trackEasing, 'cubic-bezier(.22, 1, .36, 1)');
  assert.equal(TIMINGS.carouselIntervalMs, 5000);
  assert.equal(TIMINGS.carouselCrossfadeMs, 1200);
  assert.deepEqual([TIMINGS.pageExitMs, TIMINGS.pageEnterMs, TIMINGS.pageOffsetPx], [180, 340, 22]);
  assert.deepEqual([TIMINGS.overlayEnterMs, TIMINGS.overlaySpinMsPerTurn, TIMINGS.overlayExitMs], [220, 850, 340]);
  assert.equal(TIMINGS.routeMinimumMs, 0);
  assert.equal(TIMINGS.safetyTimeoutMs, 10000);
  assert.equal(TIMINGS.anchorScrollMs, 700);
  assert.equal(TIMINGS.underlineMs, 220);
  assert.equal(TIMINGS.themeThumbMs, 300);
  assert.equal(TIMINGS.exploreBackgroundMs, 500);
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

test('UX-03 the track slide reserves the taller height, then releases it on transitionend', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const { janela, track, listeners } = fakeJanela();
  const slide = createTrackSlider({ reduced: () => false });
  const done = slide(janela, 'explorar');
  assert.equal(janela.dataset.vista, 'explorar');
  assert.equal(janela.style.minHeight, '900px');
  listeners.transitionend({ target: track, propertyName: 'transform' });
  await done;
  assert.equal(janela.style.minHeight, '');
  mock.timers.reset();
});

test('UX-03 the track slide still ends when transitionend never fires', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const { janela } = fakeJanela();
  const slide = createTrackSlider({ reduced: () => false });
  const done = slide(janela, 'explorar');
  mock.timers.tick(TIMINGS.trackMs + 120);
  await done;
  assert.equal(janela.style.minHeight, '');
  mock.timers.reset();
});

test('UX-03 reduced motion switches the panel at once with no reserved height', async () => {
  const { janela } = fakeJanela();
  const slide = createTrackSlider({ reduced: () => true });
  await slide(janela, 'explorar');
  assert.equal(janela.dataset.vista, 'explorar');
  assert.equal(janela.style.minHeight, '');
});

test('UX-03 a zero duration switches at once', async () => {
  const { janela } = fakeJanela();
  const slide = createTrackSlider({ reduced: () => false, timings: { ...TIMINGS, trackMs: 0 } });
  await slide(janela, 'explorar');
  assert.equal(janela.dataset.vista, 'explorar');
});

test('UX-03 a newer slide cancels the older one and the height is released', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const { janela } = fakeJanela();
  const slide = createTrackSlider({ reduced: () => false });
  const first = slide(janela, 'explorar');
  const second = slide(janela, 'inicio');
  await first;
  assert.equal(janela.dataset.vista, 'inicio');
  mock.timers.tick(TIMINGS.trackMs + 120);
  await second;
  assert.equal(janela.style.minHeight, '');
  mock.timers.reset();
});

test('UX-04 transitionPage swaps once between the fade out and the fade in', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const classes = new Set();
  const element = { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } };
  let swaps = 0;
  const done = transitionPage(element, () => { swaps += 1; }, { reduced: () => false });
  assert.equal(classes.has('page-exit'), true);
  assert.equal(swaps, 0);
  mock.timers.tick(TIMINGS.pageExitMs);
  assert.equal(swaps, 1);
  assert.equal(classes.has('page-enter'), true);
  mock.timers.tick(TIMINGS.pageEnterMs);
  await done;
  assert.equal(classes.size, 0);
  mock.timers.reset();
});

test('UX-05 reduced motion swaps the page at once with no classes', async () => {
  const classes = new Set();
  const element = { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } };
  let swaps = 0;
  await transitionPage(element, () => { swaps += 1; }, { reduced: () => true });
  assert.equal(swaps, 1);
  assert.equal(classes.size, 0);
});

test('UX-05 the carousel advances every 5 seconds and wraps around', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const seen = [];
  const carousel = createCarouselController({ count: 6, onChange: (state) => seen.push(state.index) });
  mock.timers.tick(5000);
  assert.deepEqual(seen, [1]);
  for (let i = 0; i < 5; i += 1) mock.timers.tick(5000);
  assert.equal(carousel.state.index, 0);
  carousel.destroy();
  mock.timers.reset();
});

test('UX-05 pause stops the carousel, and play, previous and next work', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const carousel = createCarouselController({ count: 6 });
  carousel.toggle();
  mock.timers.tick(20000);
  assert.equal(carousel.state.index, 0);
  assert.equal(carousel.state.playing, false);
  carousel.previous();
  assert.equal(carousel.state.index, 5);
  carousel.next();
  carousel.next();
  assert.equal(carousel.state.index, 1);
  carousel.toggle();
  mock.timers.tick(5000);
  assert.equal(carousel.state.index, 2);
  carousel.destroy();
  mock.timers.reset();
});

test('UX-05 reduced motion starts the carousel paused', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const carousel = createCarouselController({ count: 6, reduced: true });
  mock.timers.tick(30000);
  assert.deepEqual([carousel.state.index, carousel.state.playing], [0, false]);
  carousel.destroy();
  mock.timers.reset();
});

test('UX-05 hover and focus hold the carousel and release it together', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const carousel = createCarouselController({ count: 6 });
  carousel.hold('hover', true);
  carousel.hold('focus', true);
  mock.timers.tick(20000);
  assert.equal(carousel.state.index, 0);
  carousel.hold('hover', false);
  mock.timers.tick(20000);
  assert.equal(carousel.state.index, 0, 'focus still holds');
  carousel.hold('focus', false);
  mock.timers.tick(5000);
  assert.equal(carousel.state.index, 1);
  carousel.destroy();
  mock.timers.reset();
});

test('UX-05 destroy clears the timer', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const carousel = createCarouselController({ count: 6 });
  carousel.destroy();
  mock.timers.tick(30000);
  assert.equal(carousel.state.index, 0);
  mock.timers.reset();
});

test('UX-05 a slide button jumps to its slide and restarts the interval; a hidden tab holds the carousel', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const carousel = createCarouselController({ count: 6 });
  mock.timers.tick(3000);
  carousel.goTo(4);
  assert.equal(carousel.state.index, 4);
  mock.timers.tick(3000);
  assert.equal(carousel.state.index, 4, 'manual change restarts the 5 s interval');
  mock.timers.tick(2000);
  assert.equal(carousel.state.index, 5);
  carousel.hold('hidden', true);
  mock.timers.tick(30000);
  assert.equal(carousel.state.index, 5, 'hidden tab holds');
  carousel.hold('hidden', false);
  mock.timers.tick(5000);
  assert.equal(carousel.state.index, 0);
  carousel.destroy();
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
