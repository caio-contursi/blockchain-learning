import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NAVIGATION_EVENT,
  activatePanel,
  applyAccessDecision,
  beginNavigation,
  easeInOutCubic,
  initMenu,
  parseHash,
  panelViewFor,
  resetNavigationState,
  scrollPosition,
  scrollTargetFor,
  smoothScrollTo,
} from '../../main/resources/static/navigation.js';

// The window is an EventTarget in the browser; give Node the same shape.
const bus = new EventTarget();
globalThis.addEventListener = bus.addEventListener.bind(bus);
globalThis.removeEventListener = bus.removeEventListener.bind(bus);
globalThis.dispatchEvent = bus.dispatchEvent.bind(bus);

function recordEvents() {
  const events = [];
  const listener = ({ detail }) => events.push(`${detail.phase}(${detail.id})`);
  bus.addEventListener(NAVIGATION_EVENT, listener);
  return { events, stop: () => bus.removeEventListener(NAVIGATION_EVENT, listener) };
}

function fakeClassList() {
  const set = new Set();
  return { set, toggle: (c, on) => (on ? set.add(c) : set.delete(c)), contains: (c) => set.has(c) };
}

function fakeElement(name, log, extra = {}) {
  const attrs = new Map();
  const listeners = {};
  const el = {
    name,
    dataset: {},
    inert: false,
    classList: fakeClassList(),
    hasAttribute: (n) => attrs.has(n),
    getAttribute: (n) => attrs.get(n) ?? null,
    setAttribute: (n, v) => { attrs.set(n, String(v)); log?.push(`${name}.${n}=${v}`); },
    removeAttribute: (n) => { attrs.delete(n); log?.push(`${name}.-${n}`); },
    toggleAttribute: (n, on) => (on ? attrs.set(n, '') : attrs.delete(n)),
    focus: (options) => log?.push(`focus ${name} ${JSON.stringify(options)}`),
    addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); },
    fire: (type, event) => (listeners[type] ?? []).forEach((fn) => fn(event)),
    ...extra,
  };
  return el;
}

test('UX-04 a late completion from B after C started is ignored; C keeps its own start and complete', () => {
  resetNavigationState();
  const { events, stop } = recordEvents();
  const a = beginNavigation('route', '#inicio');
  const b = beginNavigation('route', '#laboratorio');
  const c = beginNavigation('route', '#lab-hash');
  assert.equal(c.complete(), true);
  assert.equal(b.complete(), false, 'B was closed by C, so its late completion emits nothing');
  assert.equal(a.fail(new Error('late')), false);
  stop();
  assert.deepEqual(events, ['start(1)', 'cancel(1)', 'start(2)', 'cancel(2)', 'start(3)', 'complete(3)']);
});

test('UX-04 failure and explicit cancellation close the navigation once with its own id', () => {
  resetNavigationState();
  const { events, stop } = recordEvents();
  const one = beginNavigation('route', '#avaliacoes');
  one.fail(new Error('network'));
  one.complete();
  const two = beginNavigation('panel', 'explorar');
  two.cancel();
  stop();
  assert.deepEqual(events, ['start(1)', 'error(1)', 'start(2)', 'cancel(2)']);
});

test('UX-05 the scroll uses cubic ease-in-out over 700 ms and lands exactly on the target', () => {
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(0.25), 4 * 0.25 ** 3);
  assert.equal(easeInOutCubic(0.5), 0.5);
  assert.equal(easeInOutCubic(1), 1);
  assert.equal(scrollPosition(100, 900, 0), 100);
  assert.equal(scrollPosition(100, 900, 350), 500);
  assert.equal(scrollPosition(100, 900, 700), 900);
  assert.equal(scrollPosition(100, 900, 5000), 900);
});

test('UX-05 wheel input cancels a running programmatic scroll', async () => {
  resetNavigationState();
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.scrollY = 0;
  const positions = [];
  globalThis.scrollTo = ({ top }) => positions.push(top);
  let frame = null;
  globalThis.requestAnimationFrame = (fn) => { frame = fn; return 1; };
  globalThis.cancelAnimationFrame = () => { frame = null; };
  const done = smoothScrollTo(1000);
  frame(0);
  frame(100);
  bus.dispatchEvent(new Event('wheel'));
  assert.equal(await done, 'cancel');
  assert.equal(frame, null, 'the pending frame is cancelled');
  assert.ok(positions.at(-1) < 1000);
});

test('UX-05 reduced motion jumps straight to the final position', async () => {
  resetNavigationState();
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.scrollY = 0;
  const positions = [];
  globalThis.scrollTo = ({ top }) => positions.push(top);
  globalThis.requestAnimationFrame = () => assert.fail('no animation frames with reduced motion');
  assert.equal(await smoothScrollTo(640), 'complete');
  assert.deepEqual(positions, [640]);
});

test('UX-02 the anchor target sits below the header offset and is clamped to the page', () => {
  globalThis.getComputedStyle = () => ({ scrollPaddingTop: '88px' });
  globalThis.scrollY = 200;
  globalThis.innerHeight = 800;
  const doc = { documentElement: {}, scrollingElement: { scrollHeight: 3000 } };
  const at = (top) => ({ getBoundingClientRect: () => ({ top }) });
  assert.equal(scrollTargetFor(at(500), doc), 612);
  assert.equal(scrollTargetFor(at(-500), doc), 0);
  assert.equal(scrollTargetFor(at(5000), doc), 2200);
  globalThis.getComputedStyle = () => ({ scrollPaddingTop: '' });
  assert.equal(scrollTargetFor(at(500), doc), 612, 'falls back to 72 + 16 px');
});

test('UX-03 switching panels focuses the new heading first, then makes the old panel inert and hidden', async () => {
  resetNavigationState();
  const log = [];
  const heading = fakeElement('explorar-h1', log);
  const intro = fakeElement('inicio', log);
  intro.dataset.vista = 'inicio';
  intro.querySelector = () => null;
  const explore = fakeElement('explorar', log);
  explore.dataset.vista = 'explorar';
  explore.querySelector = () => heading;
  const janela = { dataset: { vista: 'inicio' }, querySelectorAll: () => [intro, explore] };
  const slides = [];
  const slide = async (win, vista) => slides.push(`${win.dataset.vista}->${vista}`);
  const outcome = await activatePanel(janela, 'explorar', { slide });
  assert.equal(outcome, 'complete');
  assert.equal(janela.dataset.vista, 'explorar');
  assert.deepEqual(slides, ['inicio->explorar'], 'the slide starts before data-vista changes');
  const focusAt = log.findIndex((line) => line.startsWith('focus explorar-h1'));
  const hideAt = log.indexOf('inicio.aria-hidden=true');
  assert.ok(focusAt !== -1 && hideAt > focusAt, log.join('\n'));
  assert.ok(log.includes('focus explorar-h1 {"preventScroll":true}'));
  assert.equal(intro.inert, true);
  assert.equal(explore.inert, false);
  assert.equal(explore.hasAttribute('aria-hidden'), false);
});

test('UX-03 a direct link to the Laboratory resolves to the explore panel and keeps one history entry', () => {
  assert.equal(panelViewFor('laboratorio'), 'explorar');
  assert.equal(panelViewFor('inicio'), 'inicio');
  assert.equal(panelViewFor('lab-hash'), null);
  const { route, params } = parseHash('#inicio?secao=como-funciona');
  assert.equal(route, 'inicio');
  assert.equal(params.get('secao'), 'como-funciona');
});

test('UX-07 a redirect decision replaces the current history entry exactly once', () => {
  globalThis.location = { hash: '#configuracoes' };
  const replaced = [];
  const replace = (hash) => replaced.push(hash);
  assert.equal(applyAccessDecision({ action: 'redirect', to: '#entrar?proximo=%23configuracoes' }, { replace }), 'render');
  assert.deepEqual(replaced, ['#entrar?proximo=%23configuracoes']);
  globalThis.location = { hash: '#entrar?proximo=%23configuracoes' };
  applyAccessDecision({ action: 'redirect', to: '#entrar?proximo=%23configuracoes' }, { replace });
  assert.equal(replaced.length, 1, 'already there: no second entry');
  assert.equal(applyAccessDecision({ action: 'allow' }, { replace }), 'render');
  assert.equal(applyAccessDecision({ action: 'restricted' }, { replace }), 'restricted');
  assert.equal(applyAccessDecision({ action: 'retry' }, { replace }), 'retry');
  assert.equal(applyAccessDecision({ action: 'wait' }, { replace }), 'wait');
});

test('UX-02 Escape closes the menu and returns focus to the button; widening the window closes it too', () => {
  const log = [];
  globalThis.document = { documentElement: { classList: fakeClassList() } };
  let mediaChange;
  globalThis.matchMedia = () => ({ matches: true, addEventListener: (_, fn) => { mediaChange = fn; } });
  const header = fakeElement('header', log);
  const toggle = fakeElement('toggle', log);
  const body = fakeElement('body', log, { id: 'header-body' });
  const menu = initMenu({ header, toggle, body });
  assert.equal(toggle.getAttribute('aria-controls'), 'header-body');
  toggle.fire('click');
  assert.equal(menu.isOpen(), true);
  assert.equal(document.documentElement.classList.contains('menu-open'), true);
  header.fire('keydown', { key: 'Escape' });
  assert.equal(menu.isOpen(), false);
  assert.equal(log.at(-1), 'focus toggle undefined');
  toggle.fire('click');
  body.fire('click', { target: { closest: () => ({}) } });
  assert.equal(menu.isOpen(), false, 'picking an item closes the menu');
  toggle.fire('click');
  mediaChange({ matches: false });
  assert.equal(menu.isOpen(), false);
  assert.equal(document.documentElement.classList.contains('menu-open'), false, 'scrolling is unlocked');
});
