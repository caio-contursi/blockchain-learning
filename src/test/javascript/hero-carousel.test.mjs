import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { TIMINGS } from '../../main/resources/static/motion.js';
import { HERO_VIDEOS, mountHeroBackground } from '../../main/resources/static/hero-carousel.js';

const STATIC = new URL('../../main/resources/static/', import.meta.url);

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
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      contains: (name) => classes.has(name),
    };
  }
  set className(value) { this.classList.add(...value.split(/\s+/).filter(Boolean)); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  append(...nodes) { nodes.forEach((node) => { node.parent = this; this.children.push(node); }); }
  prepend(node) { node.parent = this; this.children.unshift(node); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((child) => child !== this); this.parent = null; }
  contains(node) { for (let n = node; n; n = n.parent) if (n === this) return true; return false; }
  closest(selector) { return selector.includes('a[href]') && ['A', 'BUTTON'].includes(this.tagName) ? this : null; }
  addEventListener(type, handler) { (this.listeners[type] ??= new Set()).add(handler); }
  removeEventListener(type, handler) { this.listeners[type]?.delete(handler); }
  dispatch(type, event = {}) { [...(this.listeners[type] ?? [])].forEach((handler) => handler(event)); }
  get listenerCount() { return Object.values(this.listeners).reduce((sum, set) => sum + set.size, 0); }
  get descendants() { return this.children.flatMap((child) => [child, ...child.descendants]); }
}

/** A video that starts at once, unless `refuse` is set, and ends when the test calls end(). */
class FakeVideo extends FakeNode {
  constructor(doc, env) { super(doc, 'video'); this.env = env; this.paused = true; this.loads = 0; }
  set src(value) { this.attributes.src = value; this.env.requested.push(value); }
  get src() { return this.attributes.src; }
  removeAttribute(name) { delete this.attributes[name]; }
  load() { this.loads += 1; }
  pause() { this.paused = true; }
  play() {
    this.mutedAtPlay = this.muted === true && this.playsInline === true;
    if (this.env.refuse) return Promise.reject(new Error('NotAllowedError'));
    this.paused = false;
    this.dispatch('playing');
    return Promise.resolve();
  }
  end() { this.paused = true; this.dispatch('ended'); }
}

function setup({ hidden = false, visible = true, refuse = false, ...options } = {}) {
  mock.timers.enable({ apis: ['setTimeout'] });
  const env = { requested: [], refuse, observers: [] };
  const doc = new FakeNode(null, '#document');
  doc.hidden = hidden;
  doc.createElement = (tag) => (tag === 'video' ? new FakeVideo(doc, env) : new FakeNode(doc, tag));
  const hero = new FakeNode(doc, 'section');
  const title = new FakeNode(doc, 'h1');
  const link = new FakeNode(doc, 'a');
  hero.append(title, link);
  class Observer {
    constructor(callback, init) { Object.assign(this, { callback, init, connected: true }); env.observers.push(this); }
    observe(target) { this.target = target; }
    disconnect() { this.connected = false; }
  }
  const cleanup = mountHeroBackground(hero, HERO_VIDEOS, { reduced: false, saveData: false, Observer, ...options });
  const layer = hero.children[0];
  const still = layer.children[0];
  const videos = layer.children.slice(1);
  /** `ratio` is what counts: the Laboratory page reports isIntersecting true with ratio 0. */
  const see = (ratio) => env.observers[0].callback([{ isIntersecting: true, intersectionRatio: ratio }]);
  if (visible && env.observers[0]) see(1);
  const front = () => videos.find((video) => video.classList.contains('is-front')) ?? null;
  const name = () => /(hero-\d)/.exec(front()?.src ?? '')?.[1] ?? 'still';
  const fade = () => mock.timers.tick(TIMINGS.carouselCrossfadeMs);
  /** Lets the current video finish and the fade to the next one complete. */
  const next = () => { front().end(); fade(); return name(); };
  const files = () => env.requested.map((src) => /(hero-\d)/.exec(src)[1]);
  return { env, doc, hero, title, link, layer, still, videos, see, front, name, fade, next, files, cleanup };
}

test.afterEach(() => mock.timers.reset());

test('UX-12 the five videos and their stills exist, in order, each under 1 MB', () => {
  assert.deepEqual(HERO_VIDEOS.map(({ id }) => id), ['hero-1-blocks', 'hero-2-mining', 'hero-3-network', 'hero-4-key', 'hero-5-contract']);
  for (const { src, still } of HERO_VIDEOS) {
    assert.ok(statSync(new URL(src, STATIC)).size < 1_000_000, `${src} is under 1 MB`);
    assert.ok(existsSync(new URL(still, STATIC)), `${still} exists`);
  }
});

test('UX-12 the videos play 1 to 5 and start again at 1, loading one file ahead', () => {
  const { name, next, files, fade } = setup();
  assert.equal(name(), 'hero-1');
  assert.deepEqual(files(), ['hero-1'], 'the second file waits for the first fade');
  fade();
  assert.deepEqual(files(), ['hero-1', 'hero-2'], 'never all five at once');
  assert.deepEqual([next(), next(), next(), next(), next()], ['hero-2', 'hero-3', 'hero-4', 'hero-5', 'hero-1']);
});

test('UX-12 the last frame stays under the next video until the crossfade ends', () => {
  const { layer, videos, front, fade } = setup();
  assert.equal(layer.style.props['--hero-bg-fade'], `${TIMINGS.carouselCrossfadeMs}ms`);
  fade();
  const [first, second] = videos;
  const lastFrame = first.src;
  first.end();
  assert.equal(front(), second);
  assert.equal(first.classList.contains('is-active'), true, 'the old picture is still there during the fade');
  assert.equal(first.src, lastFrame, 'and keeps its file');
  fade();
  assert.equal(first.classList.contains('is-active'), false);
  assert.match(first.src, /hero-3/, 'then it takes the video after');
});

test('UX-05 hover lets the current video finish, then the next one waits', () => {
  const { hero, front, name, fade } = setup();
  fade();
  hero.dispatch('pointerenter', { pointerType: 'mouse' });
  assert.equal(front().paused, false, 'the current video goes on');
  front().end();
  fade();
  assert.equal(name(), 'hero-1', 'its last frame stays');
  hero.dispatch('pointerleave', { pointerType: 'mouse' });
  assert.equal(name(), 'hero-2', 'the next one starts when the mouse leaves');
});

test('UX-05 a tap on a touch screen does not hold the videos', () => {
  const { hero, fade, next } = setup();
  fade();
  hero.dispatch('pointerenter', { pointerType: 'touch' });
  assert.equal(next(), 'hero-2');
});

test('UX-05 focus on a link holds the next video, focus on the h1 does not', () => {
  const { hero, title, link, front, name, next, fade } = setup();
  fade();
  hero.dispatch('focusin', { target: title });
  assert.equal(next(), 'hero-2', 'coming back to Home focuses the h1');
  hero.dispatch('focusout', { target: title, relatedTarget: link });
  hero.dispatch('focusin', { target: link });
  front().end();
  fade();
  assert.equal(name(), 'hero-2', 'a focused link holds');
  hero.dispatch('focusout', { target: link, relatedTarget: null });
  assert.equal(name(), 'hero-3');
});

test('UX-05 the videos pause at once on the Laboratory page or when scrolled away, and resume', () => {
  const { env, hero, see, front, name } = setup();
  assert.equal(env.observers[0].target, hero);
  assert.deepEqual(env.observers[0].init.threshold, [0, 0.01]);
  const playing = front();
  see(0); // isIntersecting stays true here, as it does at the window's edge
  assert.equal(playing.paused, true);
  see(0.4);
  assert.equal(playing.paused, false);
  assert.equal(name(), 'hero-1', 'the same video goes on');
});

test('UX-05 a sliver of a pixel left at the edge after a menu slide counts as out of view', () => {
  const { see, front } = setup();
  const playing = front();
  see(0.00003); // the last ratio Chrome reports at the end of the slide
  assert.equal(playing.paused, true);
  see(0.01);
  assert.equal(playing.paused, false);
});

test('UX-05 leaving during a fade downloads nothing until the hero is seen again', () => {
  const { see, fade, files, name, next } = setup();
  see(0);
  fade(); // the fade ends unseen
  assert.deepEqual(files(), ['hero-1']);
  see(1);
  assert.deepEqual(files(), ['hero-1', 'hero-2'], 'the next file loads on return');
  assert.equal(name(), 'hero-1');
  assert.equal(next(), 'hero-2');
});

test('UX-05 a file that fails while paused is replaced only when the hero is seen again', () => {
  const { see, fade, files, videos, next } = setup();
  fade();
  see(0);
  videos[1].dispatch('error'); // hero-2
  assert.deepEqual(files(), ['hero-1', 'hero-2']);
  see(1);
  assert.deepEqual(files(), ['hero-1', 'hero-2', 'hero-3']);
  assert.equal(next(), 'hero-3');
});

test('UX-05 the videos pause at once on a hidden tab and resume when it shows again', () => {
  const { doc, see, front } = setup();
  const playing = front();
  doc.hidden = true;
  doc.dispatch('visibilitychange');
  assert.equal(playing.paused, true);
  see(1);
  assert.equal(playing.paused, true, 'a visible hero does not start a hidden tab');
  doc.hidden = false;
  doc.dispatch('visibilitychange');
  assert.equal(playing.paused, false);
});

test('UX-05 nothing downloads before the hero is seen in a visible tab', () => {
  const lab = setup({ visible: false });
  lab.see(0);
  assert.deepEqual(lab.files(), []);
  lab.see(1);
  assert.deepEqual(lab.files(), ['hero-1']);
  mock.timers.reset();
  assert.deepEqual(setup({ hidden: true }).files(), []);
});

test('UX-05 reduced motion or data saver shows only the still and requests no video', () => {
  for (const options of [{ reduced: true }, { saveData: true }]) {
    const { env, layer, still } = setup({ visible: false, ...options });
    assert.equal(layer.children.length, 1);
    assert.match(still.src, /hero-1-blocks\.webp$/);
    assert.equal(still.classList.contains('is-active'), true);
    assert.deepEqual([env.requested, env.observers], [[], []]);
    mock.timers.reset();
  }
});

test('UX-12 a refused play() keeps the still, with no unhandled rejection', async () => {
  const unhandled = [];
  const listen = (error) => unhandled.push(error);
  process.on('unhandledRejection', listen);
  const { name, still, videos } = setup({ refuse: true });
  await new Promise((resolve) => { setImmediate(resolve); });
  process.off('unhandledRejection', listen);
  assert.equal(name(), 'still');
  assert.equal(still.classList.contains('is-active'), true);
  assert.equal(videos.some((video) => video.classList.contains('is-active')), false);
  assert.deepEqual(unhandled, []);
});

test('UX-12 a file that fails to load is skipped for good', () => {
  const { videos, fade, next, files } = setup();
  fade();
  videos[1].dispatch('error'); // hero-2
  assert.equal(files().at(-1), 'hero-3');
  assert.deepEqual([next(), next(), next(), next()], ['hero-3', 'hero-4', 'hero-5', 'hero-1']);
  assert.equal(next(), 'hero-3', 'the second time round skips it too');
});

test('UX-12 a file that fails while the show waits for it hands over to the next one', () => {
  const { env, videos, front, name, fade } = setup();
  fade();
  env.refuse = true; // hero-2 never starts
  front().end();
  env.refuse = false;
  videos[1].dispatch('error');
  assert.equal(name(), 'hero-3');
});

test('UX-12 when every file fails the still stays', () => {
  const { videos, still, name, files } = setup({ refuse: true });
  for (let i = 0; i < 8; i += 1) videos[0].dispatch('error');
  assert.deepEqual(files(), ['hero-1', 'hero-2', 'hero-3', 'hero-4', 'hero-5'], 'each is tried once');
  assert.equal(name(), 'still');
  assert.equal(still.classList.contains('is-active'), true);
});

test('UX-06 the background is decorative, silent and out of the tab order', () => {
  const { hero, layer, still, videos } = setup();
  assert.equal(layer.getAttribute('aria-hidden'), 'true');
  assert.equal(still.getAttribute('alt'), '');
  assert.equal(videos.length, 2);
  for (const video of videos) {
    assert.deepEqual([video.muted, video.playsInline, video.controls, video.disablePictureInPicture], [true, true, false, true]);
    assert.equal(video.getAttribute('autoplay'), null);
    assert.equal(video.getAttribute('tabindex'), null);
  }
  assert.equal(videos[0].mutedAtPlay, true, 'muted and inline before play()');
  const controls = hero.descendants.filter((node) => ['BUTTON', 'P'].includes(node.tagName) || node.getAttribute('role'));
  assert.deepEqual(controls, [], 'no caption, buttons or dots');
});

test('UX-06 cleanup stops the videos and removes their files, the listeners and the observer', () => {
  const { env, doc, hero, layer, videos, files, fade, cleanup } = setup();
  cleanup();
  assert.equal(hero.children.includes(layer), false);
  for (const video of videos) {
    assert.deepEqual([video.paused, video.src, video.loads, video.listenerCount], [true, undefined, 1, 0]);
  }
  assert.deepEqual([hero.listenerCount, doc.listenerCount, env.observers[0].connected], [0, 0, false]);
  fade();
  assert.deepEqual(files(), ['hero-1'], 'the pending load is cancelled');
});

test('UX-01 the hero headline has no animation and the background sits under the overlay', () => {
  const css = readFileSync(new URL('home.css', STATIC), 'utf8');
  assert.doesNotMatch(css, /home-heading-float/);
  assert.match(css, /#home-title\s*\{\s*animation:\s*none;/);
  assert.match(css, /\.hero-bg\s*\{[^}]*z-index:\s*-2;/);
  assert.doesNotMatch(css, /hero-carousel|home-carousel/);
});
