import test from 'node:test';
import assert from 'node:assert/strict';
import { jumpToElement } from '../../main/resources/static/anchors.js';

function fakeTarget() {
  const calls = { scroll: null, focus: null, classes: new Set(), attrs: {} };
  return {
    calls,
    offsetWidth: 0,
    scrollIntoView: (o) => { calls.scroll = o; },
    focus: (o) => { calls.focus = o; },
    hasAttribute: (n) => n in calls.attrs,
    setAttribute: (n, v) => { calls.attrs[n] = v; },
    classList: { add: (c) => calls.classes.add(c), remove: (c) => calls.classes.delete(c) },
  };
}

test('reduced motion: instant jump, focus, no highlight', () => {
  globalThis.matchMedia = () => ({ matches: true });
  const t = fakeTarget();
  jumpToElement(t);
  assert.equal(t.calls.scroll.behavior, 'auto');
  assert.equal(t.calls.attrs.tabindex, '-1');
  assert.deepEqual(t.calls.focus, { preventScroll: true });
  assert.equal(t.calls.classes.has('anchor-highlight'), false);
});

test('normal motion: smooth jump and a highlight that clears after 600ms', async () => {
  globalThis.matchMedia = () => ({ matches: false });
  const t = fakeTarget();
  jumpToElement(t);
  assert.equal(t.calls.scroll.behavior, 'smooth');
  assert.equal(t.calls.classes.has('anchor-highlight'), true);
  await new Promise((r) => setTimeout(r, 700));
  assert.equal(t.calls.classes.has('anchor-highlight'), false);
});
