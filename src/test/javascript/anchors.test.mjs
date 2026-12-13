import test from 'node:test';
import assert from 'node:assert/strict';
import { jumpToElement } from '../../main/resources/static/anchors.js';
import { resetNavigationState } from '../../main/resources/static/navigation.js';

const bus = new EventTarget();
globalThis.addEventListener = bus.addEventListener.bind(bus);
globalThis.removeEventListener = bus.removeEventListener.bind(bus);
globalThis.dispatchEvent = bus.dispatchEvent.bind(bus);
globalThis.getComputedStyle = () => ({ scrollPaddingTop: '88px' });
globalThis.document = { documentElement: {}, scrollingElement: { scrollHeight: 4000 } };
globalThis.innerHeight = 800;

function fakeTarget() {
  const calls = { focus: null, classes: new Set(), attrs: {} };
  return {
    calls,
    id: 'home-diagnostic',
    offsetWidth: 0,
    getBoundingClientRect: () => ({ top: 1000 }),
    focus: (o) => { calls.focus = o; },
    hasAttribute: (n) => n in calls.attrs,
    setAttribute: (n, v) => { calls.attrs[n] = v; },
    classList: { add: (c) => calls.classes.add(c), remove: (c) => calls.classes.delete(c) },
  };
}

test('UX-05 reduced motion: instant jump below the header, focus, no highlight', async () => {
  resetNavigationState();
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.scrollY = 0;
  const positions = [];
  globalThis.scrollTo = ({ top }) => positions.push(top);
  const t = fakeTarget();
  assert.equal(await jumpToElement(t), 'complete');
  assert.deepEqual(positions, [912]);
  assert.equal(t.calls.attrs.tabindex, '-1');
  assert.deepEqual(t.calls.focus, { preventScroll: true });
  assert.equal(t.calls.classes.has('anchor-highlight'), false);
});

test('UX-02 normal motion: animated scroll to the anchor offset and a highlight that clears after 600ms', async () => {
  resetNavigationState();
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.scrollY = 0;
  const positions = [];
  globalThis.scrollTo = ({ top }) => positions.push(top);
  let now = 0;
  globalThis.requestAnimationFrame = (fn) => setTimeout(() => fn((now += 100)), 0);
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
  const t = fakeTarget();
  const done = jumpToElement(t);
  assert.equal(t.calls.classes.has('anchor-highlight'), true);
  assert.equal(await done, 'complete');
  assert.ok(positions.length > 2, 'several animation frames');
  assert.equal(positions.at(-1), 912);
  await new Promise((r) => setTimeout(r, 700));
  assert.equal(t.calls.classes.has('anchor-highlight'), false);
});
