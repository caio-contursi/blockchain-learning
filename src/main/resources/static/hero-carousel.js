// Goal 21 MOV: the Home hero carousel. Six slides stacked in one frame and crossfaded by opacity.
import { TIMINGS, prefersReducedMotion } from './motion.js';

export const HERO_SLIDES = ['hash', 'block', 'chain', 'distributed', 'tokens', 'coinbase']
  .map((name) => ({ id: name, src: `images/home/${name}.webp` }));

/**
 * Index and timer logic with no DOM. The next slide comes every intervalMs while playing and not held
 * (hover or focus inside). A manual change restarts the interval. onChange gets the new state.
 */
export function createCarouselController({ count, intervalMs = TIMINGS.carouselIntervalMs, reduced = false, onChange = () => {} }) {
  let index = 0;
  let playing = !reduced;
  const holds = new Set();
  let timer = null;

  const snapshot = () => ({ index, playing, held: holds.size > 0 });
  const schedule = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (!playing || holds.size > 0 || count < 2) return;
    timer = setTimeout(() => { go(index + 1, false); }, intervalMs);
  };
  const go = (target, manual) => {
    index = ((target % count) + count) % count;
    schedule();
    onChange({ ...snapshot(), manual });
  };

  schedule();
  return {
    get state() { return snapshot(); },
    next: () => go(index + 1, true),
    previous: () => go(index - 1, true),
    goTo: (target) => go(target, true),
    toggle() {
      playing = !playing;
      schedule();
      onChange({ ...snapshot(), manual: true });
    },
    hold(reason, on) {
      if (on) holds.add(reason); else holds.delete(reason);
      schedule();
      onChange({ ...snapshot(), manual: false });
    },
    destroy() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}

/**
 * Mounts the carousel into `element` and returns a cleanup function.
 * slides: [{ src, caption }] (decorative images; the live caption names the slide).
 * labels: { region, previous, next, pause, play, caption(index, total, slide), goTo?(index, total, slide) }.
 * Keeps Goal 4's controls: arrow keys, swipe, one button per slide, and a pause while the tab is hidden.
 */
export function mountHeroCarousel(element, slides, labels) {
  const doc = element.ownerDocument;
  const root = doc.createElement('div');
  root.className = 'hero-carousel';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-roledescription', 'carousel');
  root.setAttribute('aria-label', labels.region);

  const frame = doc.createElement('div');
  frame.className = 'hero-carousel-frame';
  const items = slides.map((slide, position) => {
    const item = doc.createElement('div');
    item.className = 'hero-carousel-slide';
    item.setAttribute('aria-roledescription', 'slide');
    const image = doc.createElement('img');
    image.src = slide.src;
    image.alt = '';
    image.decoding = 'async';
    if (position > 0) image.loading = 'lazy';
    item.append(image);
    frame.append(item);
    return item;
  });

  const caption = doc.createElement('p');
  caption.className = 'hero-carousel-caption';
  caption.setAttribute('aria-live', 'off');
  caption.setAttribute('aria-atomic', 'true');

  const controls = doc.createElement('div');
  controls.className = 'hero-carousel-controls';
  const button = (className, glyph) => {
    const control = doc.createElement('button');
    control.type = 'button';
    control.className = `hero-carousel-button ${className}`;
    const mark = doc.createElement('span');
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = glyph;
    control.append(mark);
    return control;
  };
  const previous = button('hero-carousel-previous', '‹');
  const toggle = button('hero-carousel-toggle', '');
  const next = button('hero-carousel-next', '›');
  previous.setAttribute('aria-label', labels.previous);
  next.setAttribute('aria-label', labels.next);
  controls.append(previous, toggle, next);
  const dots = doc.createElement('div');
  dots.className = 'hero-carousel-dots';
  const dotButtons = slides.map((slide, position) => {
    const dot = doc.createElement('button');
    dot.type = 'button';
    dot.className = 'hero-carousel-dot';
    dot.dataset.slide = String(position);
    dot.setAttribute('aria-label', (labels.goTo ?? labels.caption)(position, slides.length, slide));
    dots.append(dot);
    return dot;
  });
  root.append(frame, caption, controls, dots);
  element.append(root);

  let previousIndex = -1;
  const render = ({ index, playing, held, manual }) => {
    items.forEach((item, position) => {
      const active = position === index;
      item.classList.toggle('is-active', active);
      if (active) item.removeAttribute('aria-hidden'); else item.setAttribute('aria-hidden', 'true');
    });
    dotButtons.forEach((dot, position) => {
      if (position === index) dot.setAttribute('aria-current', 'true'); else dot.removeAttribute('aria-current');
    });
    toggle.firstChild.textContent = playing ? '⏸' : '▶';
    toggle.setAttribute('aria-label', playing ? labels.pause : labels.play);
    toggle.setAttribute('aria-pressed', String(!playing));
    // Announce only when the learner drives the carousel or it is paused; auto-rotation stays silent.
    caption.setAttribute('aria-live', !playing || held || manual ? 'polite' : 'off');
    if (index !== previousIndex) {
      caption.textContent = labels.caption(index, slides.length, slides[index]);
      previousIndex = index;
    }
  };

  const controller = createCarouselController({ count: slides.length, reduced: prefersReducedMotion(), onChange: render });
  render({ ...controller.state, manual: false });

  const on = (target, type, handler, options) => { target.addEventListener(type, handler, options); return () => target.removeEventListener(type, handler, options); };
  const SWIPE_PX = 40;
  let swipeStart = null;
  if (doc.hidden) controller.hold('hidden', true);
  const removers = [
    ...dotButtons.map((dot, position) => on(dot, 'click', () => controller.goTo(position))),
    on(frame, 'pointerdown', (event) => { if (event.pointerType !== 'mouse') swipeStart = { x: event.clientX, y: event.clientY }; }),
    on(frame, 'pointercancel', () => { swipeStart = null; }),
    on(frame, 'pointerup', (event) => {
      if (!swipeStart) return;
      const dx = event.clientX - swipeStart.x;
      const dy = event.clientY - swipeStart.y;
      swipeStart = null;
      if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy)) return;
      if (dx < 0) controller.next(); else controller.previous();
    }),
    on(doc, 'visibilitychange', () => controller.hold('hidden', doc.hidden)),
    on(previous, 'click', () => controller.previous()),
    on(next, 'click', () => controller.next()),
    on(toggle, 'click', () => controller.toggle()),
    on(root, 'mouseenter', () => controller.hold('hover', true)),
    on(root, 'mouseleave', () => controller.hold('hover', false)),
    on(root, 'focusin', () => controller.hold('focus', true)),
    on(root, 'focusout', (event) => { if (!root.contains(event.relatedTarget)) controller.hold('focus', false); }),
    on(root, 'keydown', (event) => {
      if (event.key === 'ArrowLeft') { event.preventDefault(); controller.previous(); }
      if (event.key === 'ArrowRight') { event.preventDefault(); controller.next(); }
    }),
  ];
  return function cleanup() {
    controller.destroy();
    removers.forEach((remove) => remove());
    root.remove();
  };
}
