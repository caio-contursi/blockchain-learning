// Goal 21 MOV / Goal 22 B2: the Home hero background. Six images stacked behind the hero copy and crossfaded by opacity.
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
 * Goal 22 B2: the six images as the hero's decorative background, crossfaded with TIMINGS.
 * No caption, buttons or dots. The whole layer is aria-hidden, every image has alt="" and nothing is focusable.
 * It holds on hover, on focus inside the hero and while the tab is hidden. Under reduced motion it shows one
 * still image and never starts a timer. Returns a cleanup function.
 */
export function mountHeroBackground(hero, slides, {
  reduced = prefersReducedMotion(),
  intervalMs = TIMINGS.carouselIntervalMs,
  crossfadeMs = TIMINGS.carouselCrossfadeMs,
} = {}) {
  const doc = hero.ownerDocument;
  const layer = doc.createElement('div');
  layer.className = 'hero-bg';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.setProperty('--hero-bg-fade', `${crossfadeMs}ms`);
  const shown = reduced ? slides.slice(0, 1) : slides;
  const items = shown.map((slide, position) => {
    const image = doc.createElement('img');
    image.className = 'hero-bg-slide';
    image.src = slide.src;
    image.alt = '';
    image.setAttribute('alt', '');
    image.setAttribute('aria-hidden', 'true');
    image.setAttribute('draggable', 'false');
    image.decoding = 'async';
    if (position > 0) image.loading = 'lazy';
    layer.append(image);
    return image;
  });
  hero.prepend(layer);

  const render = ({ index }) => {
    items.forEach((image, position) => image.classList.toggle('is-active', position === index));
  };
  if (reduced || items.length < 2) {
    render({ index: 0 });
    return function cleanup() { layer.remove(); };
  }

  const controller = createCarouselController({ count: items.length, intervalMs, onChange: render });
  render(controller.state);
  const on = (target, type, handler) => { target.addEventListener(type, handler); return () => target.removeEventListener(type, handler); };
  if (doc.hidden) controller.hold('hidden', true);
  const removers = [
    on(doc, 'visibilitychange', () => controller.hold('hidden', doc.hidden)),
    on(hero, 'mouseenter', () => controller.hold('hover', true)),
    on(hero, 'mouseleave', () => controller.hold('hover', false)),
    on(hero, 'focusin', () => controller.hold('focus', true)),
    on(hero, 'focusout', (event) => { if (!hero.contains(event.relatedTarget)) controller.hold('focus', false); }),
  ];
  return function cleanup() {
    controller.destroy();
    removers.forEach((remove) => remove());
    layer.remove();
  };
}
