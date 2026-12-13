import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TIMINGS } from '../../main/resources/static/motion.js';
import { HERO_SLIDES, mountHeroBackground } from '../../main/resources/static/hero-carousel.js';

// A tiny DOM: just what mountHeroBackground touches.
class FakeNode {
  constructor(doc, tag) {
    this.ownerDocument = doc;
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parent = null;
    this.attributes = {};
    this.listeners = {};
    this.style = { props: {}, setProperty(name, value) { this.props[name] = value; } };
    const classes = new Set();
    this.classList = {
      add: (name) => classes.add(name),
      contains: (name) => classes.has(name),
      toggle: (name, on) => { if (on) classes.add(name); else classes.delete(name); return on; },
    };
  }
  set className(value) { value.split(/\s+/).filter(Boolean).forEach((name) => this.classList.add(name)); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  append(...nodes) { nodes.forEach((node) => { node.parent = this; this.children.push(node); }); }
  prepend(node) { node.parent = this; this.children.unshift(node); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((child) => child !== this); this.parent = null; }
  contains(node) { for (let n = node; n; n = n.parent) if (n === this) return true; return false; }
  addEventListener(type, handler) { (this.listeners[type] ??= new Set()).add(handler); }
  removeEventListener(type, handler) { this.listeners[type]?.delete(handler); }
  dispatch(type, event = {}) { [...(this.listeners[type] ?? [])].forEach((handler) => handler(event)); }
  get descendants() { return this.children.flatMap((child) => [child, ...child.descendants]); }
}

function setup({ reduced = false, hidden = false } = {}) {
  mock.timers.enable({ apis: ['setTimeout'] });
  const doc = new FakeNode(null, '#document');
  doc.hidden = hidden;
  doc.createElement = (tag) => new FakeNode(doc, tag);
  const hero = new FakeNode(doc, 'section');
  const button = new FakeNode(doc, 'a');
  hero.append(button);
  const cleanup = mountHeroBackground(hero, HERO_SLIDES, { reduced });
  const layer = hero.children[0];
  const images = layer.children;
  const active = () => images.findIndex((image) => image.classList.contains('is-active'));
  return { doc, hero, button, layer, images, active, cleanup };
}

test.afterEach(() => mock.timers.reset());

test('UX-05 the background crossfades through the six images every carouselIntervalMs', () => {
  const { layer, images, active } = setup();
  assert.equal(images.length, 6);
  assert.equal(layer.style.props['--hero-bg-fade'], `${TIMINGS.carouselCrossfadeMs}ms`);
  assert.equal(active(), 0);
  mock.timers.tick(TIMINGS.carouselIntervalMs);
  assert.equal(active(), 1);
  for (let step = 0; step < 5; step += 1) mock.timers.tick(TIMINGS.carouselIntervalMs);
  assert.equal(active(), 0);
});

test('UX-05 reduced motion shows one still slide and never rotates', () => {
  const { images, active } = setup({ reduced: true });
  assert.equal(images.length, 1);
  assert.equal(active(), 0);
  mock.timers.tick(TIMINGS.carouselIntervalMs * 10);
  assert.equal(active(), 0);
});

test('UX-05 hover, focus and a hidden tab hold the background', () => {
  const { doc, hero, button, active } = setup();
  hero.dispatch('mouseenter');
  mock.timers.tick(TIMINGS.carouselIntervalMs * 3);
  assert.equal(active(), 0, 'hover holds');
  hero.dispatch('mouseleave');
  hero.dispatch('focusin');
  mock.timers.tick(TIMINGS.carouselIntervalMs * 3);
  assert.equal(active(), 0, 'focus inside holds');
  hero.dispatch('focusout', { relatedTarget: button });
  mock.timers.tick(TIMINGS.carouselIntervalMs);
  assert.equal(active(), 0, 'focus moving inside the hero still holds');
  hero.dispatch('focusout', { relatedTarget: null });
  doc.hidden = true;
  doc.dispatch('visibilitychange');
  mock.timers.tick(TIMINGS.carouselIntervalMs * 3);
  assert.equal(active(), 0, 'a hidden tab holds');
  doc.hidden = false;
  doc.dispatch('visibilitychange');
  mock.timers.tick(TIMINGS.carouselIntervalMs);
  assert.equal(active(), 1, 'rotation resumes when every hold is gone');
});

test('UX-05 a tab that starts hidden does not rotate', () => {
  const { active } = setup({ hidden: true });
  mock.timers.tick(TIMINGS.carouselIntervalMs * 3);
  assert.equal(active(), 0);
});

test('UX-06 hero background images are decorative and out of the tab order', () => {
  const { hero, layer, images } = setup();
  assert.equal(layer.getAttribute('aria-hidden'), 'true');
  for (const image of images) {
    assert.equal(image.tagName, 'IMG');
    assert.equal(image.getAttribute('alt'), '');
    assert.equal(image.getAttribute('aria-hidden'), 'true');
    assert.equal(image.getAttribute('tabindex'), null);
  }
  const controls = hero.descendants.filter((node) => ['BUTTON', 'P'].includes(node.tagName) || node.getAttribute('role'));
  assert.deepEqual(controls, [], 'no caption, buttons, dots or carousel role');
});

test('UX-06 cleanup removes the layer and stops the timer', () => {
  const { hero, layer, active, cleanup } = setup();
  cleanup();
  assert.equal(hero.children.includes(layer), false);
  mock.timers.tick(TIMINGS.carouselIntervalMs * 2);
  assert.equal(active(), 0);
});

test('UX-01 the hero headline has no animation and the background sits under the overlay', () => {
  const css = readFileSync(new URL('../../main/resources/static/home.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /home-heading-float/);
  assert.match(css, /#home-title\s*\{\s*animation:\s*none;/);
  assert.match(css, /\.hero-bg\s*\{[^}]*z-index:\s*-2;/);
  assert.doesNotMatch(css, /hero-carousel/);
});
