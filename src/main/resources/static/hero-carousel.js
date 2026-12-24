// Goal 24 (UX-05, UX-06, UX-12): the Home hero background. Five short videos play in order behind the hero copy.
import { TIMINGS, prefersReducedMotion } from './motion.js';

/** The videos in playing order. Each has a still image with the same name. Swap or reorder them here. */
export const HERO_VIDEOS = ['hero-1-blocks', 'hero-2-mining', 'hero-3-network', 'hero-4-key', 'hero-5-contract']
  .map((name) => ({ id: name, src: `videos/home/${name}.mp4`, still: `videos/home/${name}.webp` }));

/** The hero counts as seen from 1% up. After a menu slide it can rest at the window's edge with a ratio of 0.00003. */
const MIN_VISIBLE_RATIO = 0.01;

/** Only a focused link or button holds the videos: coming back to Home focuses the h1, which is inside the hero. */
const isControl = (node) => Boolean(node?.closest?.('a[href], button'));

/**
 * Mounts the decorative background and returns its cleanup function.
 *
 * The still of the first video is the base of the layer and stays there; the videos fade in above it, so any failure
 * shows the still. Two video elements take turns: when one ends it keeps its last frame, the other one starts and fades
 * in on top, and then the video after that loads into the hidden element. At most two files load at a time.
 *
 * - `waits` (mouse over the hero, focus on a link or button): the current video finishes and the next one waits.
 * - `pauses` (hidden tab, hero out of view): everything stops at once, and nothing loads before the hero is first seen.
 * - Reduced motion or data saver: only the still, with no video element, so no video is downloaded.
 */
export function mountHeroBackground(hero, videos, {
  reduced = prefersReducedMotion(),
  saveData = globalThis.navigator?.connection?.saveData === true,
  crossfadeMs = TIMINGS.carouselCrossfadeMs,
  Observer = globalThis.IntersectionObserver,
} = {}) {
  const doc = hero.ownerDocument;
  const layer = doc.createElement('div');
  layer.className = 'hero-bg';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.setProperty('--hero-bg-fade', `${crossfadeMs}ms`);
  const still = doc.createElement('img');
  still.className = 'hero-bg-slide is-active';
  still.setAttribute('alt', '');
  still.setAttribute('draggable', 'false');
  still.decoding = 'async';
  still.src = videos[0].still;
  layer.append(still);
  hero.prepend(layer);
  if (reduced || saveData) return function cleanup() { layer.remove(); };

  const players = [0, 1].map(() => {
    const element = doc.createElement('video');
    element.className = 'hero-bg-slide';
    // Properties, set before any play(): browsers only autoplay video that is already muted and inline.
    element.muted = true;
    element.defaultMuted = true;
    element.playsInline = true;
    element.controls = false;
    element.disablePictureInPicture = true;
    element.disableRemotePlayback = true;
    element.preload = 'auto';
    layer.append(element);
    return { element, index: null, queuedAfter: null };
  });
  const broken = new Set();
  const waits = new Set();
  const pauses = new Set();
  let turn = players[0]; // the player that is running, or that starts as soon as nothing holds it
  let shown = null;      // the player on screen; null while the still shows
  let finished = false;  // the video of `turn` reached its end
  let fadeTimer = null;

  const other = (player) => players[player === players[0] ? 1 : 0];

  /** Loads the next working video after `after` into `player`. With none left, the player stays empty. While something
   *  pauses the show nothing downloads: the request waits for run(). */
  const load = (player, after) => {
    player.index = null;
    player.queuedAfter = pauses.size > 0 ? after : null;
    if (player.queuedAfter !== null) return;
    for (let step = 1; step <= videos.length; step += 1) {
      const index = (after + step) % videos.length;
      if (broken.has(index)) continue;
      player.index = index;
      player.element.src = videos[index].src;
      return;
    }
  };

  /** Moves the show forward as far as the holds allow. Safe to call at any time. */
  const run = () => {
    if (pauses.size > 0) return;
    for (const player of players) if (player.queuedAfter !== null) load(player, player.queuedAfter);
    if (finished) {
      const next = other(turn);
      if (waits.size > 0 || next.index === null) return;
      turn = next;
      finished = false;
    }
    if (turn.index === null) load(turn, -1);
    if (turn.index === null) return;
    // A rejection needs no answer: a refused autoplay leaves the picture as it is, a pause is ours, and a file that
    // cannot play also fires `error`.
    turn.element.play()?.catch?.(() => {});
  };

  const pause = (reason, on) => {
    if (on) pauses.add(reason); else pauses.delete(reason);
    if (pauses.size > 0) turn.element.pause();
    else run();
  };
  const wait = (reason, on) => {
    if (on) waits.add(reason); else waits.delete(reason);
    if (finished) run();
  };

  /** The video of `turn` is really playing: fade it in above the old picture, then prepare the one after it. */
  const reveal = (player) => {
    if (player !== turn || player === shown) return;
    const previous = other(player);
    shown = player;
    player.element.classList.add('is-active', 'is-front');
    previous.element.classList.remove('is-front');
    fadeTimer = setTimeout(() => {
      fadeTimer = null;
      previous.element.classList.remove('is-active');
      load(previous, player.index);
      if (finished) run();
    }, crossfadeMs);
  };

  const end = (player) => {
    if (player !== turn) return;
    finished = true;
    run();
  };

  const fail = (player) => {
    if (player.index === null) return;
    const failed = player.index;
    broken.add(failed);
    player.index = null;
    if (player === shown) {
      // It broke while on screen: back to the still, and on to the next video.
      shown = null;
      player.element.classList.remove('is-active', 'is-front');
      end(player);
      return;
    }
    load(player, failed);
    if (player === turn || finished) run();
  };

  const on = (target, type, handler) => {
    target.addEventListener(type, handler);
    return () => target.removeEventListener(type, handler);
  };
  const removers = [
    ...players.flatMap((player) => [
      on(player.element, 'playing', () => reveal(player)),
      on(player.element, 'ended', () => end(player)),
      on(player.element, 'error', () => fail(player)),
    ]),
    on(doc, 'visibilitychange', () => pause('hidden', doc.hidden)),
    // A tap is not a hover: a touch screen sends the enter event but no leave event.
    on(hero, 'pointerenter', (event) => { if (event.pointerType !== 'touch') wait('hover', true); }),
    on(hero, 'pointerleave', () => wait('hover', false)),
    on(hero, 'focusin', (event) => wait('focus', isControl(event.target))),
    on(hero, 'focusout', (event) => wait('focus', hero.contains(event.relatedTarget) && isControl(event.relatedTarget))),
  ];

  let observer = null;
  if (doc.hidden) pauses.add('hidden');
  if (Observer) {
    pauses.add('out of view'); // until the observer reports the first position
    // On the Laboratory page this panel only touches the window's edge. isIntersecting is true there, so use the ratio.
    observer = new Observer(
      (entries) => pause('out of view', !(entries.at(-1).intersectionRatio >= MIN_VISIBLE_RATIO)),
      { threshold: [0, MIN_VISIBLE_RATIO] },
    );
    observer.observe(hero);
  } else run();

  return function cleanup() {
    if (fadeTimer !== null) clearTimeout(fadeTimer);
    observer?.disconnect();
    removers.forEach((remove) => remove());
    for (const { element } of players) {
      element.pause();
      element.removeAttribute('src');
      element.load(); // lets go of the file and stops a download in progress
    }
    layer.remove();
  };
}
