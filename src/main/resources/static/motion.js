// Goal 21 MOV, Goal 22: every timing, the global route indicator, skeletons and the instant Home <-> Laboratory switch.
// Goal 22 (D1, D2) removed the page fade, the menu underline and the track slide: page changes are instant for everyone.
// Pure logic (createIndicatorController, skeletonShape, createTrackSlider) has no DOM, so Node tests cover it.

/** One place for every timing (milliseconds unless the name says otherwise). */
export const TIMINGS = Object.freeze({
  themeThumbMs: 300,
  anchorScrollMs: 700,
  carouselIntervalMs: 5000,
  carouselCrossfadeMs: 1200,
  overlayEnterMs: 220,
  overlayExitMs: 340,
  overlaySpinMsPerTurn: 850,
  overlayBlurPx: 9,
  spinnerPx: 52,
  spinnerBorderPx: 3,
  /** Minimum time the indicator stays up once shown. SocialTrade used 1000; BlockLab uses 0. */
  routeMinimumMs: 0,
  /** With routeMinimumMs 0, the indicator appears only if the wait lasts this long, so quick routes never flash it. */
  overlayShowDelayMs: 150,
  /** After this wait the page is unblocked and "taking longer than expected" shows. */
  safetyTimeoutMs: 10000,
});

export function prefersReducedMotion() {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
}

// ---------------------------------------------------------------------------
// Global route indicator

/**
 * Decides when the full-screen indicator shows and hides. Rules:
 * - only 'route' navigations to a route in overlayRoutes use it;
 * - a start with an id not above the newest one is stale and ignored;
 * - complete, cancel and error close only the newest navigation, so a late event of an older id
 *   never hides the indicator that belongs to a newer one;
 * - after the safety timeout the page is unblocked and the slow message shows.
 * `view` is { show(), hide(), slow() }.
 */
/** Route id of a navigation target: '#avaliacoes?x=1', 'avaliacoes' and '#avaliacoes' all give 'avaliacoes'. */
export function routeIdOf(to) {
  return String(to ?? '').replace(/^#/, '').split('?')[0];
}

export function createIndicatorController({ overlayRoutes = [], timings = TIMINGS, view, now = () => Date.now() }) {
  const routes = new Set(overlayRoutes.map(routeIdOf));
  let latest = 0;
  let current = null;
  let shown = false;
  let shownAt = 0;
  let delayTimer = null;
  let safetyTimer = null;
  let hideTimer = null;

  const stop = (timer) => { if (timer !== null) clearTimeout(timer); return null; };
  const clearPending = () => {
    delayTimer = stop(delayTimer);
    safetyTimer = stop(safetyTimer);
    hideTimer = stop(hideTimer);
  };
  const reveal = () => {
    delayTimer = null;
    if (shown) return;
    shown = true;
    shownAt = now();
    view.show();
  };
  const hideNow = () => {
    hideTimer = stop(hideTimer);
    if (!shown) return;
    shown = false;
    view.hide();
  };
  const onSafety = () => {
    safetyTimer = null;
    delayTimer = stop(delayTimer);
    if (!shown) {
      shown = true;
      shownAt = now();
      view.show();
    }
    view.slow();
  };
  const finish = () => {
    delayTimer = stop(delayTimer);
    safetyTimer = stop(safetyTimer);
    if (!shown) return;
    const remaining = Math.max(0, timings.routeMinimumMs - (now() - shownAt));
    if (remaining === 0) hideNow();
    else hideTimer = setTimeout(hideNow, remaining);
  };

  return {
    handle(detail) {
      if (!detail || !Number.isFinite(detail.id)) return;
      if (detail.phase === 'start') {
        if (detail.id <= latest) return;
        latest = detail.id;
        clearPending();
        if (detail.type !== 'route' || !routes.has(routeIdOf(detail.to))) {
          current = null;
          hideNow();
          return;
        }
        current = detail.id;
        // With a minimum above 0 the indicator appears at once; otherwise only if the wait lasts.
        const delay = timings.routeMinimumMs > 0 ? 0 : timings.overlayShowDelayMs;
        if (!shown) delayTimer = setTimeout(reveal, delay);
        safetyTimer = setTimeout(onSafety, timings.safetyTimeoutMs);
        return;
      }
      if (detail.id !== latest || current !== latest) return;
      current = null;
      finish();
    },
    /** Back, Forward and teardown: drop every timer and hide. Ids keep rising, so the next start works. */
    reset() {
      clearPending();
      current = null;
      hideNow();
    },
    get visible() { return shown; },
  };
}

function setTimingVariables(root, timings) {
  const values = {
    '--mov-theme-thumb': `${timings.themeThumbMs}ms`,
    '--mov-crossfade': `${timings.carouselCrossfadeMs}ms`,
    '--mov-overlay-in': `${timings.overlayEnterMs}ms`,
    '--mov-overlay-out': `${timings.overlayExitMs}ms`,
    '--mov-spin': `${timings.overlaySpinMsPerTurn}ms`,
    '--mov-blur': `${timings.overlayBlurPx}px`,
    '--mov-spinner': `${timings.spinnerPx}px`,
    '--mov-spinner-border': `${timings.spinnerBorderPx}px`,
  };
  for (const [name, value] of Object.entries(values)) root.style.setProperty(name, value);
}

function buildOverlay(doc) {
  const overlay = doc.createElement('div');
  overlay.className = 'motion-overlay';
  const spinner = doc.createElement('div');
  spinner.className = 'motion-spinner';
  spinner.setAttribute('aria-hidden', 'true');
  const status = doc.createElement('p');
  status.className = 'motion-status';
  status.setAttribute('role', 'status');
  overlay.append(spinner, status);
  doc.body.append(overlay);
  return { overlay, status };
}

/**
 * Mounts the global indicator once. Returns a teardown function.
 * Shown only for 'route' navigations to a route in overlayRoutes (blocklab:navigation events).
 */
export function initMotion({ overlayRoutes = [], timings = TIMINGS, doc = globalThis.document, win = globalThis.window } = {}) {
  setTimingVariables(doc.documentElement, timings);
  const { overlay, status } = buildOverlay(doc);
  // Look the text up each time it is shown: initMotion runs before the language files
  // have loaded, and the learner can switch language later.
  let lookup = null;
  const labels = import('./onboarding.js').then((module) => { lookup = module.message; }).catch(() => {});
  const label = (key) => {
    const value = lookup?.(`motion.${key}`);
    return typeof value === 'string' ? value : '';
  };

  const view = {
    show() {
      overlay.classList.remove('is-slow');
      overlay.classList.add('is-visible');
      doc.body.setAttribute('aria-busy', 'true');
      status.textContent = label('loading');
      void labels.then(() => { if (overlay.classList.contains('is-visible') && !overlay.classList.contains('is-slow')) status.textContent = label('loading'); });
    },
    hide() {
      overlay.classList.remove('is-visible', 'is-slow');
      doc.body.removeAttribute('aria-busy');
      status.textContent = '';
    },
    slow() {
      // The page is usable again; the message stays until the navigation ends.
      overlay.classList.add('is-slow');
      doc.body.removeAttribute('aria-busy');
      status.textContent = label('slow');
    },
  };
  const controller = createIndicatorController({ overlayRoutes, timings, view });
  const onNavigation = (event) => controller.handle(event.detail);
  const onHistory = () => controller.reset();
  win.addEventListener('blocklab:navigation', onNavigation);
  win.addEventListener('popstate', onHistory);
  return function teardown() {
    win.removeEventListener('blocklab:navigation', onNavigation);
    win.removeEventListener('popstate', onHistory);
    controller.reset();
    overlay.remove();
  };
}

// ---------------------------------------------------------------------------
// Skeletons

const SKELETON_SHAPES = {
  // Three lines (24, 56 and 24 px tall; 160 px, 75% and 50% wide), then three 288 px cards.
  page: {
    lines: [{ height: 24, width: '160px' }, { height: 56, width: '75%' }, { height: 24, width: '50%' }],
    cards: [{ height: 288 }, { height: 288 }, { height: 288 }],
  },
  // Protected area: a title line, four stat tiles and two panels.
  dashboard: {
    lines: [{ height: 24, width: '160px' }, { height: 40, width: '50%' }],
    cards: [{ height: 96 }, { height: 96 }, { height: 96 }, { height: 96 }, { height: 288 }, { height: 288 }],
  },
};

export function skeletonShape(shape = 'page') {
  return SKELETON_SHAPES[shape] ?? SKELETON_SHAPES.page;
}

/** Fills the region with placeholders that reserve the space, and marks it busy. Safe to call twice. */
export function showSkeleton(region, shape = 'page') {
  region.setAttribute('aria-busy', 'true');
  if (region.querySelector?.(':scope > .motion-skeleton')) return;
  const doc = region.ownerDocument;
  const { lines, cards } = skeletonShape(shape);
  const root = doc.createElement('div');
  root.className = `motion-skeleton motion-skeleton-${SKELETON_SHAPES[shape] ? shape : 'page'}`;
  root.setAttribute('aria-hidden', 'true');
  for (const line of lines) {
    const item = doc.createElement('div');
    item.className = 'motion-skeleton-line';
    item.style.height = `${line.height}px`;
    item.style.width = line.width;
    root.append(item);
  }
  const grid = doc.createElement('div');
  grid.className = 'motion-skeleton-cards';
  for (const card of cards) {
    const item = doc.createElement('div');
    item.className = 'motion-skeleton-card';
    item.style.height = `${card.height}px`;
    grid.append(item);
  }
  root.append(grid);
  region.append(root);
}

export function hideSkeleton(region) {
  region.removeAttribute('aria-busy');
  region.querySelector?.(':scope > .motion-skeleton')?.remove();
}

// ---------------------------------------------------------------------------
// Track switch (Home <-> Explore panels)

/**
 * Shows a panel of .janela > .trilho at once (Goal 22, D2: no slide for anyone). Kept as a function so
 * NAV's activatePanel keeps its contract. It sets janela.dataset.vista; NAV still owns focus, inert and aria.
 */
export function createTrackSlider() {
  return function slideTrack(janela, toVista) {
    janela.dataset.vista = toVista;
    janela.style.minHeight = '';
    return Promise.resolve();
  };
}

export const slideTrack = createTrackSlider();
